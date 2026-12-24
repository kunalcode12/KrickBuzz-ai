import {
  POINTS_EXACT,
  type LeaderboardResponse,
  type LeaderboardRow,
  type LeaderboardScope,
} from '@krikbuzz/shared';
import { and, asc, desc, eq, min, sql } from 'drizzle-orm';
import type { Database } from '../db/client';
import { predictions, users } from '../db/schema';
import { publicPicture } from '../profile/picture';

const SHOWN = 20;

/** Points only change when an over is settled, so a table is counted once per over at most. */
export class LeaderboardService {
  private readonly tables = new Map<string, Promise<LeaderboardRow[]>>();

  constructor(private readonly db: Database) {}

  /** Call when an over has been settled, or when a fan has a new name or picture. */
  forget(): void {
    this.tables.clear();
  }

  async get(
    matchId: string,
    scope: LeaderboardScope,
    fixture: number,
    userId?: string,
  ): Promise<LeaderboardResponse> {
    const table = await this.table(matchId, scope === 'match' ? fixture : null);
    return {
      scope,
      leaderboard: table.slice(0, SHOWN),
      me: table.find((row) => row.userId === userId) ?? null,
    };
  }

  private table(matchId: string, fixture: number | null): Promise<LeaderboardRow[]> {
    const key = `${matchId}:${fixture ?? 'all'}`;
    let table = this.tables.get(key);
    if (!table) {
      table = this.count(matchId, fixture);
      this.tables.set(key, table);
      table.catch(() => this.tables.delete(key));
    }
    return table;
  }

  private async count(matchId: string, fixture: number | null): Promise<LeaderboardRow[]> {
    const points = sql<number>`sum(${predictions.points})::int`;
    const exact = sql<number>`(count(*) filter (where ${predictions.points} = ${POINTS_EXACT}))::int`;
    const made = sql<number>`count(*)::int`;
    const rows = await this.db
      .select({
        userId: predictions.userId,
        name: users.name,
        picture: users.picture,
        points,
        exact,
        predictions: made,
      })
      .from(predictions)
      .innerJoin(users, eq(users.id, predictions.userId))
      .where(
        and(
          eq(predictions.matchId, matchId),
          eq(predictions.status, 'scored'),
          fixture === null ? undefined : eq(predictions.fixture, fixture),
        ),
      )
      .groupBy(predictions.userId, users.name, users.picture)
      // Level on points: more exact hits first, then fewer attempts, then whoever started earlier.
      .orderBy(desc(points), desc(exact), asc(made), asc(min(predictions.id)));
    return rows.map(({ picture, ...row }, i) => ({
      rank: i + 1,
      ...row,
      picture: publicPicture(row.userId, picture),
    }));
  }
}
