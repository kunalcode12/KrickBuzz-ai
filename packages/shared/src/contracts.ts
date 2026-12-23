import { z } from 'zod';
import { BUCKETS, type Bucket } from './cricket/predictions';
import { OVERS_PER_SIDE } from './cricket/scoring';
import type {
  Ball,
  Fixture,
  FixtureTeam,
  InningsNumber,
  MatchResult,
  MatchState,
  OverRef,
  ScoreLine,
} from './cricket/types';
import {
  ASK_MAX_LENGTH,
  CHAT_MAX_LENGTH,
  FORCED_OUTCOMES,
  NAME_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
} from './limits';

/* Requests: checked on the server, reused by the forms in the browser. */

const email = z.string().trim().toLowerCase().pipe(z.email('Enter a valid email address'));

export const signupSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Enter your name')
    .max(NAME_MAX_LENGTH, `Keep your name under ${NAME_MAX_LENGTH} characters`),
  email,
  password: z
    .string()
    .min(PASSWORD_MIN_LENGTH, `Use at least ${PASSWORD_MIN_LENGTH} characters`)
    .max(128, 'Use at most 128 characters'),
});

export const loginSchema = z.object({
  email,
  password: z.string().min(1, 'Enter your password').max(128),
});

export const predictionSchema = z.object({
  innings: z.union([z.literal(1), z.literal(2)]),
  over: z
    .int()
    .min(0)
    .max(OVERS_PER_SIDE - 1),
  bucket: z.enum(BUCKETS),
});

export const chatSchema = z.object({
  text: z
    .string()
    .trim()
    .min(1, 'Write a message first')
    .max(CHAT_MAX_LENGTH, `Keep it under ${CHAT_MAX_LENGTH} characters`),
});

export const askSchema = z.object({
  question: z
    .string()
    .trim()
    .min(1, 'Ask a question first')
    .max(ASK_MAX_LENGTH, `Keep it under ${ASK_MAX_LENGTH} characters`),
});

export const simulateSchema = z.object({
  balls: z.int().min(1).max(6).default(1),
  outcome: z.enum(FORCED_OUTCOMES).optional(),
});

export const pushSubscriptionSchema = z.object({
  endpoint: z.url().max(1000),
  keys: z.object({ p256dh: z.string().min(1).max(200), auth: z.string().min(1).max(100) }),
});

/* Responses. */

export type Role = 'fan' | 'admin';

export interface PublicUser {
  id: string;
  name: string;
  email: string;
  role: Role;
}

export interface AuthResponse {
  token: string;
  user: PublicUser;
}

export interface ApiErrorBody {
  error: { code: string; message: string; fields?: Record<string, string> };
}

export type MatchStatus = 'live' | 'finished' | 'upcoming';
export type TeamSummary = Pick<FixtureTeam, 'code' | 'name' | 'city' | 'colour'>;

export interface MatchSummary {
  id: string;
  status: MatchStatus;
  title: string;
  venue: string;
  fixture: number;
  teams: [TeamSummary, TeamSummary];
  scores: [ScoreLine | null, ScoreLine | null];
  result: string | null;
  lastSeq: number;
  startedAt: string | null;
}

export interface InningsSummary {
  fixture: number;
  innings: InningsNumber;
  headline: string;
  body: string;
  highlights: string[];
  writtenBy: 'auto' | 'ai';
}

export interface MatchSnapshot {
  match: MatchSummary;
  state: MatchState;
  /** Newest last. Holds every ball of this fixture. */
  balls: Ball[];
  summaries: InningsSummary[];
  nextOver: OverRef | null;
  viewers: number;
}

export interface LeaderboardRow {
  rank: number;
  userId: string;
  name: string;
  points: number;
  exact: number;
  predictions: number;
}

export type LeaderboardScope = 'match' | 'all';

export interface LeaderboardResponse {
  scope: LeaderboardScope;
  leaderboard: LeaderboardRow[];
  me: LeaderboardRow | null;
}

export type PredictionStatus = 'open' | 'scored' | 'void';

export interface Prediction {
  id: number;
  fixture: number;
  innings: InningsNumber;
  over: number;
  bucket: Bucket;
  status: PredictionStatus;
  points: number | null;
  createdAt: string;
}

export type PickCounts = Record<Bucket, number>;

export interface MyPredictions {
  /** This match only, oldest first. */
  predictions: Prediction[];
  /** The over that can be predicted now, and what everyone has picked for it. */
  next: (OverRef & { counts: PickCounts }) | null;
}

export interface ChatMessage {
  id: number;
  userId: string;
  name: string;
  text: string;
  /** The over it was sent in, for example "14.3". */
  at: string;
  sentAt: string;
}

/** Data behind an answer, drawn as a small card under the text. */
export type AnswerCard =
  | { kind: 'bars'; title: string; value: string; items: { label: string; value: number }[] }
  | { kind: 'stats'; title: string; items: { label: string; value: string }[] }
  | { kind: 'over'; title: string; value: string; balls: { label: string; kind: string }[] };

export interface AskResponse {
  answer: string;
  /** True when the match data cannot answer the question. */
  refused: boolean;
  card: AnswerCard | null;
  /** Which model wrote it, or FROM_SCORECARD when it was computed without one. */
  answeredBy: string;
}

/** One line of an earlier conversation. */
export interface SavedMessage {
  id: number;
  role: 'user' | 'assistant';
  content: string;
  at: string;
}

export type AskEvent =
  | { type: 'step'; label: string }
  | { type: 'text'; text: string }
  | { type: 'restart' }
  | ({ type: 'done' } & AskResponse)
  | { type: 'error'; message: string };

export interface ModelStatus {
  model: string;
  usedToday: number;
  perDay: number;
  /** Left alone for a while after an error or a rate limit. */
  paused: boolean;
}

/** For the admin page. */
export interface ServerStatus {
  server: string;
  /** Only one server bowls. The others pass its balls on. */
  bowling: boolean;
  lastSeq: number;
  secondsSinceBall: number;
  viewers: { here: number; everywhere: number };
  redis: 'off' | 'connected' | 'reconnecting';
  otherServers: number;
  memoryMb: number;
  upSeconds: number;
  ai: ModelStatus[];
}

/* Everything the server may push over the WebSocket. */

export type LiveMessage =
  | Ball
  | { type: 'hello'; matchId: string; lastSeq: number; viewers: number }
  | { type: 'resync'; reason: string; fromSeq: number }
  | { type: 'fixture'; fixture: Fixture }
  | { type: 'result'; fixture: number; result: MatchResult }
  | { type: 'commentary'; lines: { seq: number; text: string }[] }
  | { type: 'summary'; summary: InningsSummary }
  | ({ type: 'over'; fixture: number; runs: number; bucket: Bucket } & OverRef)
  | ({ type: 'picks'; fixture: number; counts: PickCounts } & OverRef)
  | { type: 'leaderboard'; scope: LeaderboardScope; leaderboard: LeaderboardRow[] }
  | { type: 'chat'; message: ChatMessage }
  | { type: 'viewers'; count: number };
