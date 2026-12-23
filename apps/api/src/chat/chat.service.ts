import {
  currentInnings,
  formatOvers,
  type ChatMessage,
  type LiveMessage,
  type MatchState,
} from '@krikbuzz/shared';
import { and, desc, eq, lt } from 'drizzle-orm';
import type { TokenUser } from '../auth/tokens';
import type { Database } from '../db/client';
import { chatMessages } from '../db/schema';
import { AppError, tooMany } from '../lib/errors';
import type { RateLimiter } from '../lib/rate-limit';
import type { Moderator } from './moderator';

const MESSAGES = 5;
const WINDOW_MS = 10_000;
const PAGE = 50;

const toMessage = (row: typeof chatMessages.$inferSelect): ChatMessage => ({
  id: row.id,
  userId: row.userId,
  name: row.name,
  text: row.text,
  at: row.at,
  sentAt: row.createdAt.toISOString(),
});

export class ChatService {
  constructor(
    private readonly db: Database,
    private readonly limiter: RateLimiter,
    private readonly moderator: Moderator,
    private readonly announce: (message: LiveMessage) => void,
  ) {}

  async send(user: TokenUser, state: MatchState, text: string): Promise<ChatMessage> {
    // Counted before moderation, so nobody can burn the AI quota by sending abuse in a loop.
    const verdict = await this.limiter.hit(`chat:${user.id}`, MESSAGES, WINDOW_MS);
    if (!verdict.allowed) {
      const seconds = Math.ceil(verdict.retryAfterMs / 1000);
      throw tooMany(
        `You can send ${MESSAGES} messages every 10 seconds. Try again in ${seconds}s.`,
        verdict.retryAfterMs,
      );
    }
    if (!(await this.moderator.allows(text))) {
      throw new AppError(
        422,
        'MESSAGE_BLOCKED',
        'That message breaks the chat rules. Keep it friendly.',
      );
    }
    const [row] = await this.db
      .insert(chatMessages)
      .values({
        matchId: state.fixture.matchId,
        userId: user.id,
        name: user.name,
        text,
        at: formatOvers(currentInnings(state).legalBalls),
      })
      .returning();
    const message = toMessage(row!);
    this.announce({ type: 'chat', message });
    return message;
  }

  /** A page of messages, oldest first. `before` is the oldest id the fan already has. */
  async history(matchId: string, before?: number): Promise<ChatMessage[]> {
    const rows = await this.db
      .select()
      .from(chatMessages)
      .where(
        and(
          eq(chatMessages.matchId, matchId),
          before === undefined ? undefined : lt(chatMessages.id, before),
        ),
      )
      .orderBy(desc(chatMessages.id))
      .limit(PAGE);
    return rows.reverse().map(toMessage);
  }
}
