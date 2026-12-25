import type { LiveMessage } from '@krikbuzz/shared';
import { Redis, type RedisOptions } from 'ioredis';
import type { Logger } from '../lib/logger';

/** Carries live messages between servers when more than one is running. */
export interface Bus {
  /** How many other servers are listening. */
  readonly peerCount: number;
  /** Fans connected to the other servers. */
  readonly peerViewers: number;
  publish(message: LiveMessage): void;
  onMessage(listener: (message: LiveMessage) => void): void;
  shareViewers(count: number): void;
  close(): Promise<void>;
}

/** For a single server: there is nobody to tell. */
export class LocalBus implements Bus {
  readonly peerCount = 0;
  readonly peerViewers = 0;
  publish(): void {}
  onMessage(): void {}
  shareViewers(): void {}
  async close(): Promise<void> {}
}

type Envelope = { from: string } & (
  | { kind: 'live'; message: LiveMessage }
  | { kind: 'here'; viewers: number; reply?: boolean }
  | { kind: 'bye' }
);

const CHANNEL = 'krikbuzz:live';
const PEER_CHECK_MS = 60_000;
/** Peers say hello at every check, so a missing one is forgotten after two silent rounds. */
const PEER_EXPIRES_MS = 2.5 * PEER_CHECK_MS;

const retryStrategy = (attempt: number) => Math.min(attempt * 500, 10_000);

export const redisOptions: RedisOptions = {
  maxRetriesPerRequest: 1,
  enableOfflineQueue: false,
  connectTimeout: 8_000,
  commandTimeout: 3_000,
  keepAlive: 30_000,
  retryStrategy,
};

/**
 * Redis pub/sub. The free Upstash plan counts every command, and a ball every 2.5 seconds is about
 * a million a month, so balls are only published while another server is there to hear them.
 */
export class RedisBus implements Bus {
  private readonly subscriber: Redis;
  private readonly listeners: ((message: LiveMessage) => void)[] = [];
  private readonly peers = new Map<string, { viewers: number; seenAt: number }>();
  private readonly timer: NodeJS.Timeout;
  private viewers = 0;

  constructor(
    url: string,
    private readonly publisher: Redis,
    private readonly me: string,
    private readonly log: Logger,
  ) {
    this.subscriber = new Redis(url, { ...redisOptions, autoResubscribe: false });
    this.subscriber.on('error', (error) => log.warn({ err: error }, 'Redis subscriber error'));
    this.subscriber.on('message', (_channel, text) => this.receive(text));
    // Also after an outage, and when Redis was away while this server started.
    this.subscriber.on('ready', () => {
      this.join().catch((error: unknown) =>
        log.warn({ err: error }, 'Could not subscribe to Redis'),
      );
    });
    this.timer = setInterval(() => this.sayHello(false), PEER_CHECK_MS);
  }

  get peerCount(): number {
    this.forgetSilentPeers();
    return this.peers.size;
  }

  get peerViewers(): number {
    let total = 0;
    for (const peer of this.peers.values()) total += peer.viewers;
    return total;
  }

  publish(message: LiveMessage): void {
    if (this.peerCount > 0) this.send({ from: this.me, kind: 'live', message });
  }

  onMessage(listener: (message: LiveMessage) => void): void {
    this.listeners.push(listener);
  }

  shareViewers(count: number): void {
    this.viewers = count;
    if (this.peerCount > 0) this.sayHello(false);
  }

  private async join(): Promise<void> {
    await this.subscriber.subscribe(CHANNEL);
    // Both connections open side by side, and a hello sent before the other one is ready gets lost.
    if (this.publisher.status === 'ready') this.sayHello(true);
    else this.publisher.once('ready', () => this.sayHello(true));
  }

  private sayHello(reply: boolean): void {
    this.send({ from: this.me, kind: 'here', viewers: this.viewers, reply });
  }

  private send(envelope: Envelope): void {
    // Losing a message is fine: other servers notice the gap and read the ball from Postgres.
    this.publisher.publish(CHANNEL, JSON.stringify(envelope)).catch((error: unknown) => {
      this.log.warn({ err: error }, 'Redis publish failed');
    });
  }

  private receive(text: string): void {
    const envelope = JSON.parse(text) as Envelope;
    const { from } = envelope;
    if (from === this.me) return;

    if (envelope.kind === 'bye') {
      this.peers.delete(from);
      return;
    }
    const known = this.peers.get(from);
    const viewers = envelope.kind === 'here' ? envelope.viewers : (known?.viewers ?? 0);
    this.peers.set(from, { viewers, seenAt: Date.now() });
    if (!known) this.log.info({ peer: from }, 'Another server joined');

    if (envelope.kind === 'live') {
      for (const listener of this.listeners) listener(envelope.message);
    } else if (envelope.reply) {
      this.sayHello(false);
    }
  }

  private forgetSilentPeers(): void {
    const cutoff = Date.now() - PEER_EXPIRES_MS;
    for (const [id, peer] of this.peers) if (peer.seenAt < cutoff) this.peers.delete(id);
  }

  async close(): Promise<void> {
    clearInterval(this.timer);
    const goodbye: Envelope = { from: this.me, kind: 'bye' };
    await this.publisher.publish(CHANNEL, JSON.stringify(goodbye)).catch(() => undefined);
    this.subscriber.disconnect();
  }
}
