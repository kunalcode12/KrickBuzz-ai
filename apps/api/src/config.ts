import { hostname } from 'node:os';
import { z } from 'zod';

const text = z.preprocess((v) => (v === '' ? undefined : v), z.string().trim().optional());
const list = z
  .string()
  .default('')
  .transform((v) =>
    v
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
  );
/** Browsers send the address of a site without a slash at the end. An empty list allows every site. */
const origins = list.transform((all) =>
  all.includes('*') ? [] : all.map((origin) => origin.replace(/\/+$/, '')),
);
const count = (fallback: number) =>
  z.preprocess(
    (v) => (v === '' ? undefined : v),
    z.coerce.number().int().positive().default(fallback),
  );

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: count(4000),
  LOG_LEVEL: text,
  /** Set by Render, and different for every running copy of a service. */
  RENDER_INSTANCE_ID: text,
  /** Set by Render too: where the service can be reached from outside. */
  RENDER_EXTERNAL_URL: text,

  DATABASE_URL: text,
  DATABASE_POOL_SIZE: count(5),
  REDIS_URL: text,

  JWT_SECRET: text,
  ADMIN_EMAIL: text,
  ADMIN_PASSWORD: text,
  WEB_ORIGINS: origins,

  BALL_INTERVAL_MS: count(2500),

  GROQ_API_KEY: text,
  GROQ_MODELS: list,
  GROQ_REQUESTS_PER_DAY: count(100),
  GEMINI_API_KEY: text,
  GEMINI_MODELS: list,
  GEMINI_REQUESTS_PER_DAY: count(500),
  GEMINI_MODERATION_MODEL: text,
  OPENROUTER_API_KEY: text,
  OPENROUTER_MODELS: list,
  OPENROUTER_REQUESTS_PER_DAY: count(50),

  VAPID_PUBLIC_KEY: text,
  VAPID_PRIVATE_KEY: text,
  VAPID_SUBJECT: text,
});

const orDefault = (models: string[], fallback: string[]) => (models.length ? models : fallback);

export function loadConfig(env: NodeJS.ProcessEnv = process.env) {
  const parsed = envSchema.safeParse(env);
  if (!parsed.success) {
    throw new Error(`Invalid environment:\n${z.prettifyError(parsed.error)}`);
  }
  const e = parsed.data;
  const production = e.NODE_ENV === 'production';

  const missing = [
    production && !e.DATABASE_URL && 'DATABASE_URL',
    production && (!e.JWT_SECRET || e.JWT_SECRET.length < 32) && 'JWT_SECRET (32+ characters)',
  ].filter(Boolean);
  if (missing.length) {
    throw new Error(`Set these environment variables before starting: ${missing.join(', ')}`);
  }

  return {
    production,
    env: e.NODE_ENV,
    port: e.PORT,
    /** Two servers with the same name would each believe that the other's turn to bowl is theirs. */
    serverId: e.RENDER_INSTANCE_ID ?? `${hostname()}:${e.PORT}`,
    publicUrl: e.RENDER_EXTERNAL_URL,
    logLevel: e.LOG_LEVEL ?? (e.NODE_ENV === 'test' ? 'silent' : 'info'),
    database: { url: e.DATABASE_URL, poolSize: e.DATABASE_POOL_SIZE },
    redisUrl: e.REDIS_URL,
    jwtSecret: e.JWT_SECRET ?? 'local-development-secret-do-not-use-anywhere-else',
    admin:
      e.ADMIN_EMAIL && e.ADMIN_PASSWORD
        ? { email: e.ADMIN_EMAIL.toLowerCase(), password: e.ADMIN_PASSWORD }
        : null,
    webOrigins: e.WEB_ORIGINS,
    ballIntervalMs: e.BALL_INTERVAL_MS,
    ai: {
      groq: {
        key: e.GROQ_API_KEY,
        perDay: e.GROQ_REQUESTS_PER_DAY,
        models: orDefault(e.GROQ_MODELS, [
          'openai/gpt-oss-120b',
          'openai/gpt-oss-20b',
          'qwen/qwen3.8-27b',
        ]),
      },
      gemini: {
        key: e.GEMINI_API_KEY,
        perDay: e.GEMINI_REQUESTS_PER_DAY,
        models: orDefault(e.GEMINI_MODELS, ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite']),
        moderationModel: e.GEMINI_MODERATION_MODEL ?? 'gemini-decision-2',
      },
      openrouter: {
        key: e.OPENROUTER_API_KEY,
        perDay: e.OPENROUTER_REQUESTS_PER_DAY,
        models: orDefault(e.OPENROUTER_MODELS, ['openrouter/free']),
      },
    },
    push:
      e.VAPID_PUBLIC_KEY && e.VAPID_PRIVATE_KEY
        ? {
            publicKey: e.VAPID_PUBLIC_KEY,
            privateKey: e.VAPID_PRIVATE_KEY,
            subject: e.VAPID_SUBJECT ?? 'mailto:push@example.com',
          }
        : null,
  };
}

export type Config = ReturnType<typeof loadConfig>;
