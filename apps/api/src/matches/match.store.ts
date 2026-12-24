import {
  BUCKETS,
  bucketFor,
  formatOvers,
  isLegal,
  pointsFor,
  runRate,
  scoreLine,
  type Ball,
  type EmojiCounts,
  type Fixture,
  type InningsState,
  type InningsSummary,
  type MatchState,
  type VoiceId,
} from '@krikbuzz/shared';
import { and, asc, between, desc, eq, gt, isNotNull, isNull, lt, lte, or, sql } from 'drizzle-orm';
import type { Database, Transaction } from '../db/client';
import {
  balls,
  fixtures,
  inningsSummaries,
  matches,
  predictions,
  type FixtureOutcome,
} from '../db/schema';

export interface Lease {
  token: number;
}

export interface Head {
  lastSeq: number;
  fixtureNumber: number;
}

export interface StoredFixture {
  fixture: Fixture;
  firstSeq: number;
  lastSeq: number | null;
  outcome: FixtureOutcome | null;
}

/** Another server has taken over the bowling, or our memory and the database disagree. */
export class LostTurnError extends Error {
  constructor() {
    super('This server no longer holds the turn to bowl');
    this.name = 'LostTurnError';
  }
}

/** Every ball renews it. After two missed balls, another server may take over. */
const LEASE_MS = 6_000;
const leaseEnd = sql`now() + ${LEASE_MS} * interval '1 millisecond'`;

/**
 * About two weeks of matches. Older deliveries go, because a free database that reaches 500 MB no
 * longer takes any writes. These need up to 290 MB.
 */
const FIXTURES_KEPT = 2000;

type BallRow = typeof balls.$inferSelect;

const toBall = (row: BallRow): Ball => ({
  type: 'ball',
  matchId: row.matchId,
  seq: row.seq,
  fixture: row.fixture,
  innings: row.innings,
  over: row.over,
  ball: row.ball,
  batter: row.batter,
  nonStriker: row.nonStriker,
  bowler: row.bowler,
  batRuns: row.batRuns,
  extras: row.extras,
  extraType: row.extraType,
  runs: row.batRuns + row.extras,
  legal: isLegal(row.extraType),
  wicket: row.wicket,
  detail: row.detail,
  score: {
    runs: row.totalRuns,
    wickets: row.totalWickets,
    overs: formatOvers(row.totalLegalBalls),
    legalBalls: row.totalLegalBalls,
    runRate: runRate(row.totalRuns, row.totalLegalBalls),
  },
  commentary: row.commentary,
  commentaryBy: row.commentaryBy,
  ...(row.voices && { voices: row.voices }),
  bowledAt: row.bowledAt.toISOString(),
});

const toRow = (ball: Ball): typeof balls.$inferInsert => ({
  ...ball,
  totalRuns: ball.score.runs,
  totalWickets: ball.score.wickets,
  totalLegalBalls: ball.score.legalBalls,
  bowledAt: new Date(ball.bowledAt),
});

const toStoredFixture = (row: typeof fixtures.$inferSelect): StoredFixture => ({
  fixture: row.data,
  firstSeq: row.firstSeq,
  lastSeq: row.lastSeq,
  outcome: row.outcome,
});

export class MatchStore {
  constructor(private readonly db: Database) {}

  /** Makes sure the match and its first fixture exist. Safe to call from several servers at once. */
  async create(matchId: string, first: Fixture): Promise<void> {
    await this.db.transaction(async (tx) => {
      const created = await tx
        .insert(matches)
        .values({ id: matchId, fixtureNumber: first.number })
        .onConflictDoNothing()
        .returning({ id: matches.id });
      if (created.length === 0) return;
      await tx.insert(fixtures).values({ matchId, number: first.number, data: first, firstSeq: 1 });
    });
  }

  async head(matchId: string): Promise<Head> {
    const [row] = await this.db
      .select({ lastSeq: matches.lastSeq, fixtureNumber: matches.fixtureNumber })
      .from(matches)
      .where(eq(matches.id, matchId));
    if (!row) throw new Error(`Match ${matchId} does not exist`);
    return row;
  }

  /**
   * Only the server holding the lease may bowl. A crashed server's lease runs out by itself.
   * `force` takes it from a healthy server, which notices on its next ball and steps back.
   */
  async takeLease(matchId: string, runnerId: string, force = false): Promise<Lease | null> {
    const free = or(
      isNull(matches.leaseUntil),
      lt(matches.leaseUntil, sql`now()`),
      eq(matches.runnerId, runnerId),
    );
    const [lease] = await this.db
      .update(matches)
      .set({ runnerId, leaseToken: sql`${matches.leaseToken} + 1`, leaseUntil: leaseEnd })
      .where(and(eq(matches.id, matchId), force ? undefined : free))
      .returning({ token: matches.leaseToken });
    return lease ?? null;
  }

  async releaseLease(matchId: string, lease: Lease): Promise<void> {
    await this.db
      .update(matches)
      .set({ leaseUntil: null })
      .where(and(eq(matches.id, matchId), eq(matches.leaseToken, lease.token)));
  }

  /**
   * Saves one ball and everything that follows from it in a single transaction: the renewed lease,
   * the points for a finished over, and at the end of a match its result and the next fixture.
   * Returns how many predictions were settled.
   */
  async append(
    ball: Ball,
    after: MatchState,
    lease: Lease,
    nextFixture: Fixture | null,
  ): Promise<number> {
    const { matchId, seq } = ball;
    const innings = after.innings[ball.innings - 1]!;

    return this.db.transaction(async (tx) => {
      const turn = await tx
        .update(matches)
        .set({
          lastSeq: seq,
          liveInnings: ball.innings,
          liveOver: ball.over,
          leaseUntil: leaseEnd,
        })
        .where(
          and(
            eq(matches.id, matchId),
            eq(matches.lastSeq, seq - 1),
            eq(matches.leaseToken, lease.token),
          ),
        )
        .returning({ id: matches.id });
      if (turn.length === 0) throw new LostTurnError();

      await tx.insert(balls).values(toRow(ball));

      const over = innings.overs.at(-1)!;
      if (!over.complete && !innings.closed) return 0;

      const settled = await this.settleOver(tx, ball, over.runs);
      if (innings.closed) await this.voidUnbowledOvers(tx, ball);
      if (after.result && nextFixture) await this.finish(tx, after, nextFixture);
      return settled;
    });
  }

  private async settleOver(tx: Transaction, ball: Ball, runs: number): Promise<number> {
    const actual = bucketFor(runs);
    const cases = BUCKETS.map((b) => sql`when ${b} then ${pointsFor(b, actual)}::smallint`);
    const settled = await tx
      .update(predictions)
      .set({
        status: 'scored',
        points: sql`case ${predictions.bucket} ${sql.join(cases, sql` `)} end`,
      })
      .where(and(this.openPredictions(ball), eq(predictions.over, ball.over)))
      .returning({ id: predictions.id });
    return settled.length;
  }

  /** An innings can end early. Predictions for overs that never happened score nothing. */
  private async voidUnbowledOvers(tx: Transaction, ball: Ball): Promise<void> {
    await tx.update(predictions).set({ status: 'void' }).where(this.openPredictions(ball));
  }

  private openPredictions(ball: Ball) {
    return and(
      eq(predictions.matchId, ball.matchId),
      eq(predictions.fixture, ball.fixture),
      eq(predictions.innings, ball.innings),
      eq(predictions.status, 'open'),
    );
  }

  private async finish(tx: Transaction, after: MatchState, next: Fixture): Promise<void> {
    const { matchId, number } = after.fixture;
    const [first, second] = after.innings as [InningsState, InningsState];
    await tx
      .update(fixtures)
      .set({
        lastSeq: after.lastSeq,
        outcome: { scores: [scoreLine(first), scoreLine(second)], result: after.result!.text },
        finishedAt: new Date(),
      })
      .where(and(eq(fixtures.matchId, matchId), eq(fixtures.number, number)));
    await tx
      .insert(fixtures)
      .values({ matchId, number: next.number, data: next, firstSeq: after.lastSeq + 1 });
    await tx
      .update(matches)
      .set({ fixtureNumber: next.number, liveInnings: 1, liveOver: -1 })
      .where(eq(matches.id, matchId));
  }

  async ballsAfter(matchId: string, seq: number, limit: number): Promise<Ball[]> {
    const rows = await this.db
      .select()
      .from(balls)
      .where(and(eq(balls.matchId, matchId), gt(balls.seq, seq)))
      .orderBy(asc(balls.seq))
      .limit(limit);
    return rows.map(toBall);
  }

  async ballsBetween(matchId: string, first: number, last: number): Promise<Ball[]> {
    const rows = await this.db
      .select()
      .from(balls)
      .where(and(eq(balls.matchId, matchId), between(balls.seq, first, last)))
      .orderBy(asc(balls.seq));
    return rows.map(toBall);
  }

  async fixture(matchId: string, number: number): Promise<StoredFixture | null> {
    const [row] = await this.db
      .select()
      .from(fixtures)
      .where(and(eq(fixtures.matchId, matchId), eq(fixtures.number, number)));
    return row ? toStoredFixture(row) : null;
  }

  async finishedFixtures(matchId: string, limit: number): Promise<StoredFixture[]> {
    const rows = await this.db
      .select()
      .from(fixtures)
      .where(and(eq(fixtures.matchId, matchId), isNotNull(fixtures.outcome)))
      .orderBy(desc(fixtures.number))
      .limit(limit);
    return rows.map(toStoredFixture);
  }

  async summaries(matchId: string, fixture: number): Promise<InningsSummary[]> {
    const rows = await this.db
      .select()
      .from(inningsSummaries)
      .where(and(eq(inningsSummaries.matchId, matchId), eq(inningsSummaries.fixture, fixture)))
      .orderBy(asc(inningsSummaries.innings));
    return rows.map(({ matchId: _, ...summary }) => summary);
  }

  async saveSummary(matchId: string, summary: InningsSummary): Promise<void> {
    await this.db
      .insert(inningsSummaries)
      .values({ matchId, ...summary })
      .onConflictDoUpdate({
        target: [inningsSummaries.matchId, inningsSummaries.fixture, inningsSummaries.innings],
        set: summary,
      });
  }

  async saveCommentary(matchId: string, lines: { seq: number; text: string }[]): Promise<void> {
    const values = lines.map((l) => sql`(${l.seq}::int, ${l.text}::text)`);
    await this.db.execute(sql`
      update ${balls} set commentary = line.text, commentary_by = 'ai'
      from (values ${sql.join(values, sql`, `)}) as line(seq, text)
      where ${balls.matchId} = ${matchId} and ${balls.seq} = line.seq`);
  }

  /** The same balls told by one of the characters. */
  async saveVoice(
    matchId: string,
    voice: VoiceId,
    lines: { seq: number; text: string }[],
  ): Promise<void> {
    const values = lines.map((l) => sql`(${l.seq}::int, ${l.text}::text)`);
    await this.db.execute(sql`
      update ${balls}
      set voices = coalesce(voices, '{}'::jsonb) || jsonb_build_object(${voice}::text, line.text)
      from (values ${sql.join(values, sql`, `)}) as line(seq, text)
      where ${balls.matchId} = ${matchId} and ${balls.seq} = line.seq`);
  }

  async saveReactions(matchId: string, all: [seq: number, counts: EmojiCounts][]): Promise<void> {
    const values = all.map(([seq, n]) => sql`(${seq}::int, ${JSON.stringify(n)}::jsonb)`);
    await this.db.execute(sql`
      update ${balls} set reactions = said.counts
      from (values ${sql.join(values, sql`, `)}) as said(seq, counts)
      where ${balls.matchId} = ${matchId} and ${balls.seq} = said.seq`);
  }

  async reactions(matchId: string, first: number, last: number): Promise<Map<number, EmojiCounts>> {
    const rows = await this.db
      .select({ seq: balls.seq, reactions: balls.reactions })
      .from(balls)
      .where(
        and(
          eq(balls.matchId, matchId),
          between(balls.seq, first, last),
          isNotNull(balls.reactions),
        ),
      );
    return new Map(rows.map((row) => [row.seq, row.reactions!]));
  }

  /** Called once per match, so each run removes very little. */
  async forgetOldBalls(
    matchId: string,
    currentFixture: number,
    keep = FIXTURES_KEPT,
  ): Promise<void> {
    const oldest = await this.fixture(matchId, currentFixture - keep);
    if (!oldest?.lastSeq) return;
    await this.db
      .delete(balls)
      .where(and(eq(balls.matchId, matchId), lte(balls.seq, oldest.lastSeq)));
  }
}
