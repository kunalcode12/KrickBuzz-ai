import type {
  BallDetail,
  Bucket,
  ChatAttachment,
  Emoji,
  EmojiCounts,
  ExtraType,
  Fixture,
  InningsNumber,
  PredictionStatus,
  Role,
  ScoreLine,
  Verdict,
  VoiceId,
  Wicket,
} from '@krikbuzz/shared';
import {
  type AnyPgColumn,
  bigint,
  bigserial,
  customType,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  unique,
  uuid,
} from 'drizzle-orm/pg-core';

/*
 * Row level security is on for every table and no policy is defined. The API connects as the table
 * owner, which is not affected, while Supabase's public REST API gets nothing.
 */

const createdAt = timestamp('created_at', { withTimezone: true }).notNull().defaultNow();

const bytea = customType<{ data: Buffer }>({ dataType: () => 'bytea' });

export const users = pgTable('users', {
  id: uuid('id').primaryKey().defaultRandom(),
  email: text('email').notNull().unique(),
  name: text('name').notNull(),
  passwordHash: text('password_hash').notNull(),
  role: text('role').$type<Role>().notNull().default('fan'),
  /** "avatar:lion" for a drawn picture, or "photo:3f2a91c0" for version 3f2a91c0 of an upload. */
  picture: text('picture'),
  createdAt,
}).enableRLS();

/** Kept apart from the users, so that reading a name never drags a photo along. */
export const userPhotos = pgTable('user_photos', {
  userId: uuid('user_id')
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  version: text('version').notNull(),
  type: text('type').notNull(),
  bytes: bytea('bytes').notNull(),
}).enableRLS();

/**
 * One row per live match. `lastSeq` hands out ball numbers, and `liveInnings` / `liveOver` say which
 * over has started, so locking this row puts balls and predictions in a strict order.
 */
export const matches = pgTable('matches', {
  id: text('id').primaryKey(),
  lastSeq: integer('last_seq').notNull().default(0),
  fixtureNumber: integer('fixture_number').notNull().default(0),
  liveInnings: smallint('live_innings').notNull().default(1),
  liveOver: smallint('live_over').notNull().default(-1),
  /** The server that is bowling right now, and until when it may do so without renewing. */
  runnerId: text('runner_id'),
  leaseToken: integer('lease_token').notNull().default(0),
  leaseUntil: timestamp('lease_until', { withTimezone: true }),
}).enableRLS();

export interface FixtureOutcome {
  scores: [ScoreLine, ScoreLine];
  result: string;
}

export const fixtures = pgTable(
  'fixtures',
  {
    matchId: text('match_id')
      .notNull()
      .references(() => matches.id),
    number: integer('number').notNull(),
    data: jsonb('data').$type<Fixture>().notNull(),
    firstSeq: integer('first_seq').notNull(),
    lastSeq: integer('last_seq'),
    outcome: jsonb('outcome').$type<FixtureOutcome>(),
    finishedAt: timestamp('finished_at', { withTimezone: true }),
  },
  (t) => [primaryKey({ columns: [t.matchId, t.number] })],
).enableRLS();

export const balls = pgTable(
  'balls',
  {
    matchId: text('match_id').notNull(),
    seq: integer('seq').notNull(),
    fixture: integer('fixture').notNull(),
    innings: smallint('innings').$type<InningsNumber>().notNull(),
    over: smallint('over').notNull(),
    ball: smallint('ball').notNull(),
    batter: text('batter').notNull(),
    nonStriker: text('non_striker').notNull(),
    bowler: text('bowler').notNull(),
    batRuns: smallint('bat_runs').notNull(),
    extras: smallint('extras').notNull(),
    extraType: text('extra_type').$type<ExtraType>(),
    wicket: jsonb('wicket').$type<Wicket>(),
    detail: jsonb('detail').$type<BallDetail>().notNull(),
    /** The innings total once this ball was bowled. */
    totalRuns: smallint('total_runs').notNull(),
    totalWickets: smallint('total_wickets').notNull(),
    totalLegalBalls: smallint('total_legal_balls').notNull(),
    commentary: text('commentary').notNull(),
    commentaryBy: text('commentary_by').$type<'auto' | 'ai'>().notNull().default('auto'),
    voices: jsonb('voices').$type<Partial<Record<VoiceId, string>>>(),
    reactions: jsonb('reactions').$type<EmojiCounts>(),
    bowledAt: timestamp('bowled_at', { withTimezone: true }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.matchId, t.seq] })],
).enableRLS();

export const inningsSummaries = pgTable(
  'innings_summaries',
  {
    matchId: text('match_id').notNull(),
    fixture: integer('fixture').notNull(),
    innings: smallint('innings').$type<InningsNumber>().notNull(),
    headline: text('headline').notNull(),
    body: text('body').notNull(),
    highlights: jsonb('highlights').$type<string[]>().notNull(),
    writtenBy: text('written_by').$type<'auto' | 'ai'>().notNull(),
  },
  (t) => [primaryKey({ columns: [t.matchId, t.fixture, t.innings] })],
).enableRLS();

export const predictions = pgTable(
  'predictions',
  {
    id: bigserial('id', { mode: 'number' }).primaryKey(),
    matchId: text('match_id').notNull(),
    fixture: integer('fixture').notNull(),
    innings: smallint('innings').$type<InningsNumber>().notNull(),
    over: smallint('over').notNull(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    bucket: text('bucket').$type<Bucket>().notNull(),
    status: text('status').$type<PredictionStatus>().notNull().default('open'),
    points: smallint('points'),
    createdAt,
  },
  (t) => [
    // The real guard against double predictions. Two requests at the same instant cannot both win.
    unique('one_prediction_per_over').on(t.matchId, t.fixture, t.innings, t.over, t.userId),
    index('predictions_by_user').on(t.userId, t.matchId, t.fixture),
  ],
).enableRLS();

export const chatMessages = pgTable(
  'chat_messages',
  {
    id: bigserial('id', { mode: 'number' }).primaryKey(),
    matchId: text('match_id').notNull(),
    /** Null for the AI. */
    userId: uuid('user_id').references(() => users.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    text: text('text').notNull(),
    at: text('at').notNull(),
    replyTo: bigint('reply_to', { mode: 'number' }).references((): AnyPgColumn => chatMessages.id, {
      onDelete: 'set null',
    }),
    attachment: jsonb('attachment').$type<ChatAttachment>(),
    verdict: text('verdict').$type<Verdict>(),
    createdAt,
  },
  (t) => [index('chat_by_match').on(t.matchId, t.id.desc())],
).enableRLS();

/** One reaction per fan and message. A new one takes the place of the old one. */
export const chatReactions = pgTable(
  'chat_reactions',
  {
    messageId: bigint('message_id', { mode: 'number' })
      .notNull()
      .references(() => chatMessages.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    emoji: text('emoji').$type<Emoji>().notNull(),
  },
  (t) => [primaryKey({ columns: [t.messageId, t.userId] })],
).enableRLS();

/** Past questions and answers, so a follow-up like "and his strike rate?" makes sense. */
export const askMessages = pgTable(
  'ask_messages',
  {
    id: bigserial('id', { mode: 'number' }).primaryKey(),
    matchId: text('match_id').notNull(),
    fixture: integer('fixture').notNull(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    role: text('role').$type<'user' | 'assistant'>().notNull(),
    content: text('content').notNull(),
    createdAt,
  },
  (t) => [index('ask_by_user').on(t.userId, t.matchId, t.id.desc())],
).enableRLS();

export const pushSubscriptions = pgTable('push_subscriptions', {
  endpoint: text('endpoint').primaryKey(),
  p256dh: text('p256dh').notNull(),
  auth: text('auth').notNull(),
  activeUntil: timestamp('active_until', { withTimezone: true }).notNull(),
  createdAt,
}).enableRLS();

/** Requests sent to each AI model per day, so a restart does not forget the free quota. */
export const aiUsage = pgTable(
  'ai_usage',
  {
    day: text('day').notNull(),
    model: text('model').notNull(),
    requests: integer('requests').notNull(),
  },
  (t) => [primaryKey({ columns: [t.day, t.model] })],
).enableRLS();
