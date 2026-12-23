import type {
  Bucket,
  InningsNumber,
  LiveMessage,
  OverRef,
  PickCounts,
  Prediction,
} from '@krikbuzz/shared';
import { and, eq, sql } from 'drizzle-orm';
import type { Database } from '../db/client';
import { matches, predictions } from '../db/schema';
import { conflict } from '../lib/errors';
import type { Logger } from '../lib/logger';

const PICKS_EVERY_MS = 1_000;

const toPrediction = (row: typeof predictions.$inferSelect): Prediction => ({
  id: row.id,
  fixture: row.fixture,
  innings: row.innings,
  over: row.over,
  bucket: row.bucket,
  status: row.status,
  points: row.points,
  createdAt: row.createdAt.toISOString(),
});

/** Has this over started, given the over being bowled right now? */
const isLocked = (pick: OverRef, live: { liveInnings: number; liveOver: number }) =>
  pick.innings < live.liveInnings ||
  (pick.innings === live.liveInnings && pick.over <= live.liveOver);

export class PredictionService {
  private picksTimer: NodeJS.Timeout | null = null;

  constructor(
    private readonly db: Database,
    private readonly announce: (message: LiveMessage) => void,
    private readonly log: Logger,
  ) {}

  /**
   * Places a prediction. The match row is locked while we look at it, and bowling a ball needs the
   * same row. So a prediction is either saved before the over's first ball exists, or refused.
   */
  async place(
    matchId: string,
    userId: string,
    pick: { innings: InningsNumber; over: number; bucket: Bucket },
  ): Promise<Prediction> {
    const saved = await this.db.transaction(async (tx) => {
      const [live] = await tx
        .select({
          fixture: matches.fixtureNumber,
          liveInnings: matches.liveInnings,
          liveOver: matches.liveOver,
        })
        .from(matches)
        .where(eq(matches.id, matchId))
        .for('share');
      if (!live || isLocked(pick, live)) {
        throw conflict('OVER_LOCKED', 'That over has already started, so predictions are closed');
      }
      const [row] = await tx
        .insert(predictions)
        .values({ matchId, fixture: live.fixture, userId, ...pick })
        .onConflictDoNothing()
        .returning();
      if (!row) throw conflict('ALREADY_PREDICTED', 'You already predicted this over');
      return row;
    });
    this.sharePicksSoon(matchId, saved);
    return toPrediction(saved);
  }

  /** A fan's predictions for one match, oldest first. */
  async mine(matchId: string, userId: string, fixture: number): Promise<Prediction[]> {
    const rows = await this.db
      .select()
      .from(predictions)
      .where(
        and(
          eq(predictions.userId, userId),
          eq(predictions.matchId, matchId),
          eq(predictions.fixture, fixture),
        ),
      )
      .orderBy(predictions.innings, predictions.over);
    return rows.map(toPrediction);
  }

  async picks(matchId: string, fixture: number, { innings, over }: OverRef): Promise<PickCounts> {
    const rows = await this.db
      .select({ bucket: predictions.bucket, count: sql<number>`count(*)::int` })
      .from(predictions)
      .where(
        and(
          eq(predictions.matchId, matchId),
          eq(predictions.fixture, fixture),
          eq(predictions.innings, innings),
          eq(predictions.over, over),
        ),
      )
      .groupBy(predictions.bucket);
    const counts: PickCounts = { '0-5': 0, '6-10': 0, '11+': 0 };
    for (const { bucket, count } of rows) counts[bucket] = count;
    return counts;
  }

  /** However many fans predict in the same second, everyone gets one update. */
  private sharePicksSoon(matchId: string, pick: OverRef & { fixture: number }): void {
    const { fixture, innings, over } = pick;
    this.picksTimer ??= setTimeout(() => {
      this.picksTimer = null;
      this.picks(matchId, fixture, { innings, over })
        .then((counts) => this.announce({ type: 'picks', fixture, innings, over, counts }))
        .catch((error: unknown) => this.log.warn({ err: error }, 'Could not count picks'));
    }, PICKS_EVERY_MS);
  }

  close(): void {
    if (this.picksTimer) clearTimeout(this.picksTimer);
  }
}
