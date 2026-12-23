import { setTimeout as sleep } from 'node:timers/promises';
import {
  applyBall,
  bucketFor,
  describeBall,
  isLegal,
  scoreLine,
  type Ball,
  type Delivery,
  type ForcedOutcome,
  type InningsState,
  type MatchResult,
} from '@krikbuzz/shared';
import { createGate } from '../lib/async';
import type { Logger } from '../lib/logger';
import type { MatchFeed } from '../matches/match.feed';
import { LostTurnError, type Lease, type MatchStore } from '../matches/match.store';
import { nextDelivery } from './engine';
import type { Rng } from './rng';
import { createFixture } from './schedule';

const RETRY_MS = 1_000;
/** How often a server that is not bowling checks whether it should take over. */
const FOLLOW_MS = 1_000;

export interface RunnerOptions {
  feed: MatchFeed;
  store: MatchStore;
  log: Logger;
  rng: Rng;
  runnerId: string;
  intervalMs: number;
  /** How long to wait for balls from another server before reading them from the database. */
  quietMs: number;
}

export interface BallEvent {
  ball: Ball;
  /** The innings the ball belongs to, after it was bowled. */
  innings: InningsState;
  /** Set on the last ball of a match. */
  result: MatchResult | null;
  settledPredictions: number;
}

/**
 * Bowls the match. Every server runs one of these, but only the one holding the lease bowls. The
 * others follow, and one of them takes over within seconds if it stops.
 */
export class MatchRunner {
  private lease: Lease | null = null;
  private nextBallAt = 0;
  private readonly oneAtATime = createGate(1);
  private readonly stopping = new AbortController();
  private readonly listeners: ((event: BallEvent) => void)[] = [];
  private running: Promise<void> | null = null;

  constructor(private readonly options: RunnerOptions) {}

  get isBowling(): boolean {
    return this.lease !== null;
  }

  /** Called on the bowling server only, after the ball is saved and sent. */
  onBall(listener: (event: BallEvent) => void): void {
    this.listeners.push(listener);
  }

  start(): void {
    this.running ??= this.run();
  }

  async stop(): Promise<void> {
    this.stopping.abort();
    await this.running;
    await this.oneAtATime(async () => {
      if (!this.lease) return;
      const { store, feed } = this.options;
      await store.releaseLease(feed.match.id, this.lease).catch(() => undefined);
      this.lease = null;
    });
  }

  /** Bowls straight away for an admin, taking over from another server if necessary. */
  async bowlNow(count: number, outcome?: ForcedOutcome): Promise<Ball[]> {
    const bowled: Ball[] = [];
    while (bowled.length < count) {
      const ball = await this.oneAtATime(async () => {
        if (!this.lease) await this.takeOver(true);
        return this.bowl(outcome);
      });
      this.nextBallAt = performance.now() + this.options.intervalMs;
      bowled.push(ball);
    }
    return bowled;
  }

  private async run(): Promise<void> {
    const { log } = this.options;
    while (!this.stopping.signal.aborted) {
      let wait: number;
      try {
        wait = await this.oneAtATime(() => this.tick());
      } catch (error) {
        // The ball may or may not have been saved. Dropping the lease makes us read the truth back.
        this.lease = null;
        wait = RETRY_MS;
        if (error instanceof LostTurnError) log.info('Another server is bowling now');
        else log.error({ err: error }, 'Could not bowl, trying again');
      }
      await sleep(wait, undefined, { signal: this.stopping.signal }).catch(() => undefined);
    }
  }

  /** Does whatever is due and returns how long to wait before looking again. */
  private async tick(): Promise<number> {
    if (!this.lease && !(await this.takeOver(false))) {
      const { feed, quietMs } = this.options;
      if (feed.quietFor > quietMs) await feed.sync();
      return FOLLOW_MS;
    }
    const now = performance.now();
    if (now >= this.nextBallAt) {
      // Counting from the planned time instead of now stops small delays from adding up.
      this.nextBallAt = Math.max(this.nextBallAt + this.options.intervalMs, now);
      await this.bowl();
    }
    return Math.max(0, this.nextBallAt - performance.now());
  }

  private async takeOver(force: boolean): Promise<boolean> {
    const { store, feed, runnerId, log } = this.options;
    const lease = await store.takeLease(feed.match.id, runnerId, force);
    if (!lease) return false;
    await feed.sync();
    this.lease = lease;
    this.nextBallAt = performance.now();
    log.info({ seq: feed.match.lastSeq }, 'This server is bowling');
    return true;
  }

  private async bowl(outcome?: ForcedOutcome): Promise<Ball> {
    const { feed, store, rng, log } = this.options;
    const { id, state } = feed.match;
    const delivery = nextDelivery(state, rng, outcome);
    const seq = state.lastSeq + 1;
    const after = applyBall(state, { ...delivery, seq });
    const innings = after.innings[delivery.innings - 1]!;
    const ball = toBall(id, seq, delivery, innings);
    const next = after.result ? createFixture(id, state.fixture.number + 1, rng) : null;

    // Save first, then tell the fans. Nobody ever sees a ball that is not in the database.
    const settledPredictions = await store.append(ball, after, this.lease!, next);
    feed.announce(ball);

    const over = innings.overs.at(-1)!;
    if (over.complete || innings.closed) {
      feed.announce({
        type: 'over',
        fixture: ball.fixture,
        innings: ball.innings,
        over: ball.over,
        runs: over.runs,
        bucket: bucketFor(over.runs),
      });
    }
    if (after.result && next) {
      feed.announce({ type: 'result', fixture: ball.fixture, result: after.result });
      feed.announce({ type: 'fixture', fixture: next });
      store.forgetOldBalls(id, next.number).catch((error: unknown) => {
        log.warn({ err: error }, 'Could not remove old balls');
      });
    }
    const event = { ball, innings, result: after.result, settledPredictions };
    for (const listener of this.listeners) listener(event);
    return ball;
  }
}

function toBall(matchId: string, seq: number, d: Delivery, innings: InningsState): Ball {
  return {
    type: 'ball',
    matchId,
    seq,
    ...d,
    runs: d.batRuns + d.extras,
    legal: isLegal(d.extraType),
    score: scoreLine(innings),
    commentary: describeBall(d, innings, seq),
    commentaryBy: 'auto',
    bowledAt: new Date().toISOString(),
  };
}
