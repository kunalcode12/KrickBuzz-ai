import { STATUS_CODES, type IncomingMessage, type Server } from 'node:http';
import type { Duplex } from 'node:stream';
import {
  VOICES,
  type Ball,
  type FanMessage,
  type LiveMessage,
  type VoiceId,
} from '@krikbuzz/shared';
import { WebSocketServer, type RawData, type WebSocket } from 'ws';
import type { Logger } from '../lib/logger';
import type { LiveMatch } from '../matches/live-match';
import type { MatchStore } from '../matches/match.store';
import { readFanMessage } from './fan-message';

const MAX_CONNECTIONS = 3000;
const HEARTBEAT_MS = 30_000;
const VIEWERS_MS = 3_000;
const REPLAY_PAGE = 500;
/** A client this far behind on reading is cut off. It reconnects and replays what it missed. */
const MAX_BUFFERED_BYTES = 1_000_000;
/** A fan may send this many messages at once, and gets this many more every second. */
const BURST = 12;
const PER_SECOND = 5;

const CLOSE_RESTARTING = 1012;
const CLOSE_TRY_AGAIN = 1013;

interface Session {
  socket: WebSocket;
  lastSeq: number;
  /** False while missed balls are still being sent. */
  live: boolean;
  answeredPing: boolean;
  voice: VoiceId;
  allowance: { left: number; at: number };
}

interface HubOptions {
  match: LiveMatch;
  store: MatchStore;
  log: Logger;
  /** Fans on other servers, so everyone sees the same number. */
  peerViewers: () => number;
  onViewers: (localCount: number) => void;
  onFanMessage: (message: Exclude<FanMessage, { type: 'voice' }>) => void;
}

/** `since` is optional. Anything that is not a whole number counts as missing. */
function parseSince(value: string | null): number | null {
  if (value === null || !/^-?\d+$/.test(value.trim())) return null;
  return Math.max(0, Number(value));
}

const parseVoice = (value: string | null): VoiceId => VOICES.find((id) => id === value) ?? 'desk';

/** Keeps one busy finger, or one script, from flooding everybody else. */
function mayAct({ allowance }: Session, now = performance.now()): boolean {
  allowance.left = Math.min(BURST, allowance.left + ((now - allowance.at) / 1000) * PER_SECOND);
  allowance.at = now;
  if (allowance.left < 1) return false;
  allowance.left--;
  return true;
}

export class Hub {
  private readonly sockets = new WebSocketServer({
    noServer: true,
    clientTracking: false,
    // Compressing costs CPU per fan. Without it, one ball is turned into JSON once for everybody.
    perMessageDeflate: false,
    maxPayload: 1024,
  });
  private readonly sessions = new Set<Session>();
  private readonly timers: NodeJS.Timeout[];
  private shownViewers = 0;

  constructor(private readonly options: HubOptions) {
    this.timers = [
      setInterval(() => this.checkHeartbeats(), HEARTBEAT_MS),
      setInterval(() => this.shareViewers(), VIEWERS_MS),
    ];
  }

  get localViewers(): number {
    return this.sessions.size;
  }

  get viewers(): number {
    return this.sessions.size + this.options.peerViewers();
  }

  /** The character most fans here are listening to, or null when everybody prefers the desk. */
  get favouriteVoice(): VoiceId | null {
    const votes = new Map<VoiceId, number>();
    for (const { voice } of this.sessions) {
      if (voice !== 'desk') votes.set(voice, (votes.get(voice) ?? 0) + 1);
    }
    return [...votes].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
  }

  attach(server: Server): void {
    server.on('upgrade', (request, socket, head) => this.upgrade(request, socket, head));
  }

  private upgrade(request: IncomingMessage, socket: Duplex, head: Buffer): void {
    socket.on('error', () => socket.destroy());
    const reject = (status: number) => {
      socket.end(`HTTP/1.1 ${status} ${STATUS_CODES[status]}\r\nConnection: close\r\n\r\n`);
    };

    const url = new URL(request.url ?? '/', 'http://localhost');
    if (url.pathname !== '/ws') return reject(404);
    if (url.searchParams.get('matchId') !== this.options.match.id) return reject(404);
    if (this.sessions.size >= MAX_CONNECTIONS) return reject(503);

    const since = parseSince(url.searchParams.get('since'));
    const voice = parseVoice(url.searchParams.get('voice'));
    this.sockets.handleUpgrade(request, socket, head, (ws) => this.open(ws, since, voice));
  }

  private open(socket: WebSocket, since: number | null, voice: VoiceId): void {
    const { match, log } = this.options;
    const session: Session = {
      socket,
      lastSeq: match.lastSeq,
      live: false,
      answeredPing: true,
      voice,
      allowance: { left: BURST, at: performance.now() },
    };
    this.sessions.add(session);
    socket.on('close', () => this.sessions.delete(session));
    socket.on('error', () => socket.terminate());
    socket.on('pong', () => {
      session.answeredPing = true;
    });
    socket.on('message', (data) => this.receive(session, data));

    this.send(session, {
      type: 'hello',
      matchId: match.id,
      lastSeq: match.lastSeq,
      viewers: this.viewers,
    });
    if (since === null) {
      session.live = true;
      return;
    }
    this.replay(session, since).catch((error: unknown) => {
      log.warn({ err: error }, 'Replay failed');
      socket.close(CLOSE_TRY_AGAIN, 'Try again');
    });
  }

  private receive(session: Session, data: RawData): void {
    if (!mayAct(session)) return;
    const message = readFanMessage(data);
    if (message?.type === 'voice') session.voice = message.voice;
    else if (message) this.options.onFanMessage(message);
  }

  /**
   * Sends every missed ball, oldest first, then switches the fan to live. The last step reads from
   * memory and has no await in it, so no ball can slip in between or be sent twice.
   */
  private async replay(session: Session, since: number): Promise<void> {
    const { match, store } = this.options;
    const plan = match.planReplay(since);
    if (plan.resync) {
      this.send(session, { type: 'resync', reason: plan.resync, fromSeq: plan.after + 1 });
    }
    session.lastSeq = plan.after;

    let recent = match.ballsAfter(session.lastSeq);
    while (recent === null) {
      const page = await store.ballsAfter(match.id, session.lastSeq, REPLAY_PAGE);
      if (page.length === 0) throw new Error(`No balls stored after ${session.lastSeq}`);
      if (session.socket.readyState !== session.socket.OPEN) return;
      for (const ball of page) this.sendBall(session, ball);
      recent = match.ballsAfter(session.lastSeq);
    }
    for (const ball of recent) this.sendBall(session, ball);
    session.live = true;
  }

  private send(session: Session, message: LiveMessage): void {
    session.socket.send(JSON.stringify(message));
  }

  private sendBall(session: Session, ball: Ball): void {
    this.send(session, ball);
    session.lastSeq = ball.seq;
  }

  broadcast(message: LiveMessage): void {
    const payload = Buffer.from(JSON.stringify(message));
    const seq = message.type === 'ball' ? message.seq : null;
    for (const session of this.sessions) {
      if (!session.live) continue;
      if (session.socket.bufferedAmount > MAX_BUFFERED_BYTES) {
        session.socket.terminate();
        continue;
      }
      if (seq !== null) {
        if (seq <= session.lastSeq) continue;
        session.lastSeq = seq;
      }
      session.socket.send(payload, { binary: false });
    }
  }

  private checkHeartbeats(): void {
    for (const session of this.sessions) {
      if (!session.answeredPing) {
        session.socket.terminate();
        continue;
      }
      session.answeredPing = false;
      session.socket.ping();
    }
  }

  private shareViewers(): void {
    this.options.onViewers(this.sessions.size);
    const count = this.viewers;
    if (count === this.shownViewers) return;
    this.shownViewers = count;
    this.broadcast({ type: 'viewers', count });
  }

  close(): void {
    this.timers.forEach(clearInterval);
    for (const { socket } of this.sessions) socket.close(CLOSE_RESTARTING, 'Server restarting');
    this.sockets.close();
  }
}
