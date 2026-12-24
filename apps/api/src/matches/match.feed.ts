import type { Ball, LiveMessage } from '@krikbuzz/shared';
import type { Logger } from '../lib/logger';
import type { Bus } from '../realtime/bus';
import type { Hub } from '../realtime/hub';
import type { LiveMatch } from './live-match';
import type { MatchStore } from './match.store';

const PAGE = 500;

type Listener = (message: LiveMessage) => void;

/**
 * The one path to the fans. Every message updates the match in memory first, then goes out to the
 * sockets on this server, then to the other servers.
 */
export class MatchFeed {
  private syncing: Promise<void> | null = null;
  private readonly listeners: Listener[] = [];
  /** Balls bowled while this server was starting are missing, so it begins by looking for them. */
  private lastBallAt = -Infinity;

  constructor(
    readonly match: LiveMatch,
    private readonly store: MatchStore,
    private readonly hub: Hub,
    private readonly bus: Bus,
    private readonly log: Logger,
  ) {
    bus.onMessage((message) => this.receive(message));
  }

  /** Milliseconds since the last ball reached this server. */
  get quietFor(): number {
    return performance.now() - this.lastBallAt;
  }

  onMessage(listener: Listener): void {
    this.listeners.push(listener);
  }

  /** For news made on this server. */
  announce(message: LiveMessage): void {
    this.deliver(message);
    this.bus.publish(message);
  }

  /** For news made on another server. A missing ball is fetched before anything is sent. */
  private receive(message: LiveMessage): void {
    const { match } = this;
    if (message.type === 'ball') {
      if (message.seq <= match.lastSeq) return;
      const isNext = message.seq === match.lastSeq + 1;
      if (!isNext || message.fixture !== match.state.fixture.number) {
        this.syncInBackground();
        return;
      }
    }
    if (message.type === 'fixture') {
      const { number } = message.fixture;
      if (number <= match.state.fixture.number) return;
      if (!match.state.result) {
        this.syncInBackground();
        return;
      }
    }
    this.deliver(message);
  }

  private deliver(message: LiveMessage): void {
    const { match } = this;
    switch (message.type) {
      case 'ball':
        match.apply(message);
        this.lastBallAt = performance.now();
        break;
      case 'fixture':
        match.startFixture(message.fixture);
        break;
      case 'commentary':
        match.setCommentary(message.lines);
        break;
      case 'summary':
        match.setSummary(message.summary);
        break;
      case 'reactions':
        match.addReactions(message);
        break;
    }
    this.hub.broadcast(message);
    for (const listener of this.listeners) listener(message);
  }

  private syncInBackground(): void {
    this.sync().catch((error: unknown) => this.log.warn({ err: error }, 'Could not catch up'));
  }

  /** Brings memory in line with the database and passes on every ball that was missed. */
  sync(): Promise<void> {
    this.syncing ??= this.catchUp().finally(() => {
      this.syncing = null;
    });
    return this.syncing;
  }

  private async catchUp(): Promise<void> {
    const { match, store } = this;
    const head = await store.head(match.id);
    while (match.lastSeq < head.lastSeq) {
      const page = await store.ballsAfter(match.id, match.lastSeq, PAGE);
      if (page.length === 0) break;
      for (const ball of page) await this.catchUpWith(ball);
    }
    if (match.state.fixture.number < head.fixtureNumber) await this.openFixture(head.fixtureNumber);
  }

  private async catchUpWith(ball: Ball): Promise<void> {
    if (ball.fixture > this.match.state.fixture.number) await this.openFixture(ball.fixture);
    // A live message may have delivered this ball while we were waiting for the database.
    if (ball.seq === this.match.lastSeq + 1) this.deliver(ball);
  }

  private async openFixture(number: number): Promise<void> {
    const stored = await this.store.fixture(this.match.id, number);
    if (stored && number > this.match.state.fixture.number) {
      this.deliver({ type: 'fixture', fixture: stored.fixture });
    }
  }
}
