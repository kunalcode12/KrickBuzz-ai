import {
  AI_NAME,
  ballMark,
  currentInnings,
  formatOvers,
  type ChatAttachment,
  type ChatInput,
  type ChatMessage,
  type Emoji,
  type EmojiCounts,
  type LiveMessage,
} from '@krikbuzz/shared';
import { and, count, desc, eq, inArray, lt, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import type { AuthService } from '../auth/auth.service';
import type { TokenUser } from '../auth/tokens';
import type { Database } from '../db/client';
import { chatMessages, chatReactions, users } from '../db/schema';
import { AppError, forbidden, notFound, tooMany } from '../lib/errors';
import type { Logger } from '../lib/logger';
import type { RateLimiter } from '../lib/rate-limit';
import type { LiveMatch } from '../matches/live-match';
import { publicPicture } from '../profile/picture';
import type { Moderator } from './moderator';
import { callsTheUmpire, type ThirdUmpire } from './third-umpire';

const MESSAGES = 5;
const WINDOW_MS = 10_000;
const REVIEWS = 6;
const REVIEW_WINDOW_MS = 60_000;
const REACTIONS = 30;
const SHARE_REACTIONS_EVERY_MS = 1_000;
const PAGE = 50;
const QUOTE_LENGTH = 140;

interface Options {
  db: Database;
  match: LiveMatch;
  auth: AuthService;
  /** Shared by all servers. */
  limiter: RateLimiter;
  /** Counts on this server only. Good enough for reactions, and it costs nothing. */
  localLimiter: RateLimiter;
  moderator: Moderator;
  umpire: ThirdUmpire;
  announce: (message: LiveMessage) => void;
  log: Logger;
}

type Row = typeof chatMessages.$inferSelect;
type Author = { name: string; picture: string | null };
type Quoted = { id: number; name: string; text: string; attachment: ChatAttachment | null };

const seconds = (ms: number) => Math.ceil(ms / 1000);

/** Fans may only post GIFs from the library, never a picture from just anywhere. */
function isFromLibrary(url: string): boolean {
  const { protocol, hostname } = new URL(url);
  return protocol === 'https:' && hostname.endsWith('.klipy.com');
}

/** What a quote says about a message without words. */
function inWords({ text, attachment }: Pick<Quoted, 'text' | 'attachment'>): string {
  if (text) return text.length > QUOTE_LENGTH ? `${text.slice(0, QUOTE_LENGTH - 1)}…` : text;
  switch (attachment?.kind) {
    case 'gif':
      return 'GIF';
    case 'sticker':
      return 'Sticker';
    case 'ball':
      return `Ball ${attachment.over}: ${attachment.text}`;
    default:
      return '';
  }
}

function toMessage(row: Row, author: Author | null, quoted: Quoted | null): ChatMessage {
  const picture = author && row.userId ? publicPicture(row.userId, author.picture) : undefined;
  return {
    id: row.id,
    userId: row.userId,
    // Whoever has a new name since then is shown under the new one.
    name: author?.name ?? row.name,
    ...(picture && { picture }),
    text: row.text,
    at: row.at,
    sentAt: row.createdAt.toISOString(),
    ...(quoted && { replyTo: { id: quoted.id, name: quoted.name, text: inWords(quoted) } }),
    ...(row.attachment && { attachment: row.attachment }),
    ...(row.verdict && { verdict: row.verdict }),
  };
}

export class ChatService {
  /** Messages with new reactions that nobody has been told about yet. */
  private readonly reacted = new Set<number>();
  private shareTimer: NodeJS.Timeout | null = null;
  /** The newest page, which everybody asks for first. */
  private newest: Promise<ChatMessage[]> | null = null;

  constructor(private readonly options: Options) {}

  async send(user: TokenUser, input: ChatInput): Promise<ChatMessage> {
    // Counted before moderation, so nobody can burn the AI quota by sending abuse in a loop.
    await this.admit(user, callsTheUmpire(input.text));
    const attachment = this.lookUp(input.attachment);
    const words = [input.text, attachment?.kind === 'gif' && attachment.alt];
    const [allowed, author, quoted] = await Promise.all([
      this.isFriendly(words.filter(Boolean).join(' ')),
      this.authorOf(user.id),
      input.replyTo === undefined ? null : this.quote(input.replyTo),
    ]);
    if (!allowed) {
      throw new AppError(
        422,
        'MESSAGE_BLOCKED',
        'That message breaks the chat rules. Keep it friendly.',
      );
    }
    const message = await this.post(
      { userId: user.id, name: user.name, text: input.text, attachment },
      author,
      quoted,
    );
    if (callsTheUmpire(input.text)) this.reviewInBackground(message, quoted);
    return message;
  }

  private async admit(user: TokenUser, wantsReview: boolean): Promise<void> {
    const { limiter } = this.options;
    const verdict = await limiter.hit(`chat:${user.id}`, MESSAGES, WINDOW_MS);
    if (!verdict.allowed) {
      throw tooMany(
        `You can send ${MESSAGES} messages every 10 seconds. Try again in ${seconds(verdict.retryAfterMs)}s.`,
        verdict.retryAfterMs,
      );
    }
    if (!wantsReview) return;
    const review = await limiter.hit(`umpire:${user.id}`, REVIEWS, REVIEW_WINDOW_MS);
    if (!review.allowed) {
      throw tooMany(
        `The ${AI_NAME.toLowerCase()} needs a short break. Try again in ${seconds(review.retryAfterMs)}s.`,
        review.retryAfterMs,
      );
    }
  }

  private isFriendly(words: string): Promise<boolean> | boolean {
    return words === '' || this.options.moderator.allows(words);
  }

  /** Everything a fan attaches is checked or looked up here. Nothing is taken on trust. */
  private lookUp(attachment: ChatInput['attachment']): ChatAttachment | null {
    if (!attachment) return null;
    if (attachment.kind === 'gif' && !isFromLibrary(attachment.url)) {
      throw new AppError(400, 'INVALID_INPUT', 'Pick a GIF from the list');
    }
    if (attachment.kind !== 'ball') return attachment;
    const ball = this.options.match.ball(attachment.seq);
    if (!ball) throw new AppError(400, 'INVALID_INPUT', 'That ball is from an earlier match');
    return {
      kind: 'ball',
      seq: ball.seq,
      over: `${ball.over}.${ball.ball}`,
      mark: ballMark(ball),
      text: ball.commentary,
    };
  }

  private async authorOf(userId: string): Promise<Author | null> {
    const [author] = await this.options.db
      .select({ name: users.name, picture: users.picture })
      .from(users)
      .where(eq(users.id, userId));
    return author ?? null;
  }

  private async quote(id: number): Promise<Quoted> {
    const { db, match } = this.options;
    const [row] = await db
      .select()
      .from(chatMessages)
      .where(and(eq(chatMessages.id, id), eq(chatMessages.matchId, match.id)));
    if (!row) throw new AppError(400, 'INVALID_INPUT', 'That message has been deleted');
    return row;
  }

  private async post(
    values: Pick<Row, 'userId' | 'name' | 'text'> & Partial<Pick<Row, 'attachment' | 'verdict'>>,
    author: Author | null,
    quoted: Quoted | null,
  ): Promise<ChatMessage> {
    const { db, match, announce } = this.options;
    const [row] = await db
      .insert(chatMessages)
      .values({
        ...values,
        matchId: match.id,
        at: formatOvers(currentInnings(match.state).legalBalls),
        replyTo: quoted?.id ?? null,
      })
      .returning();
    const message = toMessage(row!, author, quoted);
    announce({ type: 'chat', message });
    return message;
  }

  /** The fan's message is out already. The umpire takes a few seconds, like on TV. */
  private reviewInBackground(message: ChatMessage, quoted: Quoted | null): void {
    const { umpire, log } = this.options;
    const claim = quoted ? inWords(quoted) : undefined;
    umpire
      .review(message.text, claim)
      .then(({ text, verdict }) => {
        // The answer quotes what was checked, which is seldom the "@ai" that asked for it.
        const checked = quoted ?? { ...message, attachment: message.attachment ?? null };
        return this.post({ userId: null, name: AI_NAME, text, verdict }, null, checked);
      })
      .catch((error: unknown) => log.warn({ err: error }, 'Review failed'));
  }

  /** One reaction per fan and message. Null takes it back. */
  async react(user: TokenUser, messageId: number, emoji: Emoji | null): Promise<EmojiCounts> {
    const { db, localLimiter } = this.options;
    const verdict = await localLimiter.hit(`react:${user.id}`, REACTIONS, WINDOW_MS);
    if (!verdict.allowed) throw tooMany('That is a lot of reactions', verdict.retryAfterMs);
    if (!(await this.exists(messageId))) throw notFound('Message');

    const mine = and(eq(chatReactions.messageId, messageId), eq(chatReactions.userId, user.id));
    if (emoji) {
      await db
        .insert(chatReactions)
        .values({ messageId, userId: user.id, emoji })
        .onConflictDoUpdate({
          target: [chatReactions.messageId, chatReactions.userId],
          set: { emoji },
        });
    } else {
      await db.delete(chatReactions).where(mine);
    }
    this.forget();
    this.reacted.add(messageId);
    this.shareTimer ??= setTimeout(() => void this.shareReactions(), SHARE_REACTIONS_EVERY_MS);
    return (await this.countReactions([messageId])).get(messageId) ?? {};
  }

  /** However many fans react in the same second, everybody gets one message about it. */
  private async shareReactions(): Promise<void> {
    const { announce, log } = this.options;
    this.shareTimer = null;
    const ids = [...this.reacted];
    this.reacted.clear();
    try {
      const totals = await this.countReactions(ids);
      const messages = ids.map((id) => ({ id, counts: totals.get(id) ?? {} }));
      announce({ type: 'chat-reactions', messages });
    } catch (error) {
      log.warn({ err: error }, 'Could not count reactions');
    }
  }

  private async exists(messageId: number): Promise<boolean> {
    const { db, match } = this.options;
    const [row] = await db
      .select({ id: chatMessages.id })
      .from(chatMessages)
      .where(and(eq(chatMessages.id, messageId), eq(chatMessages.matchId, match.id)));
    return row !== undefined;
  }

  private async countReactions(messageIds: number[]): Promise<Map<number, EmojiCounts>> {
    const totals = new Map<number, EmojiCounts>();
    if (messageIds.length === 0) return totals;
    const { messageId, emoji } = chatReactions;
    const rows = await this.options.db
      .select({ messageId, emoji, n: count() })
      .from(chatReactions)
      .where(inArray(messageId, messageIds))
      .groupBy(messageId, emoji);
    for (const row of rows) {
      totals.set(row.messageId, { ...totals.get(row.messageId), [row.emoji]: row.n });
    }
    return totals;
  }

  /** Adds what this fan has put under the messages. */
  private async withMine(messages: ChatMessage[], userId: string): Promise<ChatMessage[]> {
    const ids = messages.filter((message) => message.reactions).map((message) => message.id);
    if (ids.length === 0) return messages;
    const rows = await this.options.db
      .select({ messageId: chatReactions.messageId, emoji: chatReactions.emoji })
      .from(chatReactions)
      .where(and(eq(chatReactions.userId, userId), inArray(chatReactions.messageId, ids)));
    const mine = new Map(rows.map(({ messageId, emoji }) => [messageId, emoji]));
    return messages.map((message) => {
      const emoji = mine.get(message.id);
      return emoji ? { ...message, mine: emoji } : message;
    });
  }

  /** Fans may take back their own words. An admin may remove anything. */
  async remove(user: TokenUser, messageId: number): Promise<void> {
    const { db, auth, match, announce } = this.options;
    const [row] = await db
      .select({ userId: chatMessages.userId })
      .from(chatMessages)
      .where(and(eq(chatMessages.id, messageId), eq(chatMessages.matchId, match.id)));
    if (!row) throw notFound('Message');
    if (row.userId !== user.id && (await auth.roleOf(user.id)) !== 'admin') {
      throw forbidden('You can only delete your own messages');
    }
    await db.delete(chatMessages).where(eq(chatMessages.id, messageId));
    announce({ type: 'chat-removed', id: messageId });
  }

  /** A page of messages, oldest first. `before` is the oldest id the fan already has. */
  async history(before?: number, userId?: string): Promise<ChatMessage[]> {
    const messages = await (before === undefined ? this.newestPage() : this.load(before));
    return userId ? this.withMine(messages, userId) : messages;
  }

  /** A crowd that opens the chat together costs one query, not one each. */
  private newestPage(): Promise<ChatMessage[]> {
    if (!this.newest) {
      this.newest = this.load();
      this.newest.catch(() => this.forget());
    }
    return this.newest;
  }

  /** Something in the chat has changed, here or on another server. */
  forget(): void {
    this.newest = null;
  }

  private async load(before?: number): Promise<ChatMessage[]> {
    const { db, match } = this.options;
    const quoted = alias(chatMessages, 'quoted');
    const quotedAuthor = alias(users, 'quoted_author');
    const rows = await db
      .select({
        row: chatMessages,
        author: { name: users.name, picture: users.picture },
        quoted: {
          id: quoted.id,
          name: sql<string>`coalesce(${quotedAuthor.name}, ${quoted.name})`,
          text: quoted.text,
          attachment: quoted.attachment,
        },
      })
      .from(chatMessages)
      .leftJoin(users, eq(users.id, chatMessages.userId))
      .leftJoin(quoted, eq(quoted.id, chatMessages.replyTo))
      .leftJoin(quotedAuthor, eq(quotedAuthor.id, quoted.userId))
      .where(
        and(
          eq(chatMessages.matchId, match.id),
          before === undefined ? undefined : lt(chatMessages.id, before),
        ),
      )
      .orderBy(desc(chatMessages.id))
      .limit(PAGE);

    const totals = await this.countReactions(rows.map(({ row }) => row.id));
    return rows.reverse().map(({ row, author, quoted }) => {
      const reactions = totals.get(row.id);
      return {
        ...toMessage(row, author, quoted?.id ? quoted : null),
        ...(reactions && { reactions }),
      };
    });
  }

  close(): void {
    if (this.shareTimer) clearTimeout(this.shareTimer);
  }
}
