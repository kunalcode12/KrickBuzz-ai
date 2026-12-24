import type { FanMessage, LiveMessage } from '@krikbuzz/shared';

/** A ball arrives every 2.5 seconds, so a silence this long means the line is dead. */
const SILENCE_MS = 8_000;
const CONNECT_MS = 20_000;
const FIRST_RETRY_MS = 600;
const LONGEST_RETRY_MS = 10_000;

export type ConnectionStatus = 'connecting' | 'live' | 'reconnecting';

interface ConnectionOptions {
  /** Asked for on every attempt, because the last ball we have keeps changing. */
  url: () => string;
  onMessage: (message: LiveMessage) => void;
  onStatus: (status: ConnectionStatus) => void;
}

/** Keeps one WebSocket open. It notices silent failures and reconnects by itself. */
export class LiveConnection {
  private socket: WebSocket | null = null;
  private wanted = false;
  private attempts = 0;
  private lastHeard = 0;
  private retryTimer: ReturnType<typeof setTimeout> | undefined;
  private silenceTimer: ReturnType<typeof setTimeout> | undefined;

  constructor(private readonly options: ConnectionOptions) {}

  start(): void {
    this.wanted = true;
    this.attempts = 0;
    this.options.onStatus('connecting');
    this.open();
  }

  stop(): void {
    this.wanted = false;
    this.drop();
  }

  /** For when the phone is back online or the tab is visible again. Skips the waiting time. */
  wake(): void {
    if (!this.wanted) return;
    const healthy = this.socket !== null && Date.now() - this.lastHeard < SILENCE_MS;
    if (healthy) return;
    this.attempts = 0;
    this.open();
  }

  /** An emoji is worth nothing a minute later, so without a connection it is not kept for later. */
  send(message: FanMessage): boolean {
    if (this.socket?.readyState !== WebSocket.OPEN) return false;
    this.socket.send(JSON.stringify(message));
    return true;
  }

  private open(): void {
    this.drop();
    const socket = new WebSocket(this.options.url());
    this.socket = socket;
    this.expectMessageWithin(CONNECT_MS);
    socket.onmessage = ({ data }: MessageEvent<string>) => {
      const message = JSON.parse(data) as LiveMessage;
      this.expectMessageWithin(SILENCE_MS);
      if (message.type === 'hello') {
        this.attempts = 0;
        this.options.onStatus('live');
      }
      this.options.onMessage(message);
    };
    socket.onclose = () => this.retry();
  }

  private expectMessageWithin(ms: number): void {
    this.lastHeard = Date.now();
    clearTimeout(this.silenceTimer);
    this.silenceTimer = setTimeout(() => this.retry(), ms);
  }

  /** Waits a little longer after every failure. The random part keeps fans from all returning at once. */
  private retry(): void {
    this.drop();
    if (!this.wanted) return;
    this.options.onStatus('reconnecting');
    const longest = Math.min(LONGEST_RETRY_MS, FIRST_RETRY_MS * 2 ** this.attempts);
    this.attempts += 1;
    this.retryTimer = setTimeout(() => this.open(), longest * (0.5 + Math.random() / 2));
  }

  private drop(): void {
    clearTimeout(this.retryTimer);
    clearTimeout(this.silenceTimer);
    if (!this.socket) return;
    this.socket.onmessage = null;
    this.socket.onclose = null;
    this.socket.close();
    this.socket = null;
  }
}
