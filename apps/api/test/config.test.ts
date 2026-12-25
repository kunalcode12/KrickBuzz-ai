import { expect, it } from 'vitest';
import { modelsFrom } from '../src/ai/models';
import { loadConfig } from '../src/config';

const SECRET = 'a-long-random-secret-of-32-characters';

it('runs locally with no configuration at all', () => {
  const config = loadConfig({});
  expect(config).toMatchObject({ production: false, port: 4000, ballIntervalMs: 2500, push: null });
  expect(modelsFrom(config.ai)).toEqual([]);
});

it('treats empty lines in a .env file as not set', () => {
  const config = loadConfig({ GROQ_API_KEY: '', PORT: '', DATABASE_URL: '', GROQ_MODELS: '' });
  expect(config.port).toBe(4000);
  expect(config.database.url).toBeUndefined();
  expect(config.ai.groq.models[0]).toBe('openai/gpt-oss-120b');
});

it('refuses to start in production without a database and a real secret', () => {
  expect(() => loadConfig({ NODE_ENV: 'production' })).toThrow(/DATABASE_URL, JWT_SECRET/);
  expect(() =>
    loadConfig({ NODE_ENV: 'production', DATABASE_URL: 'postgres://x', JWT_SECRET: 'short' }),
  ).toThrow(/JWT_SECRET/);
  const config = loadConfig({
    NODE_ENV: 'production',
    DATABASE_URL: 'postgres://x',
    JWT_SECRET: SECRET,
  });
  expect(config.production).toBe(true);
});

it('takes the address of the website however it was pasted', () => {
  const allowed = (text: string) => loadConfig({ WEB_ORIGINS: text }).webOrigins;
  expect(allowed('https://a.app/, https://b.app')).toEqual(['https://a.app', 'https://b.app']);
  expect(allowed('*')).toEqual([]);
});

it('gives every running copy a name of its own', () => {
  expect(loadConfig({ RENDER_INSTANCE_ID: 'srv-1-abcde' }).serverId).toBe('srv-1-abcde');
  expect(loadConfig({ PORT: '4001' }).serverId).not.toBe(loadConfig({ PORT: '4002' }).serverId);
});

it('uses the providers there are keys for, in the order Groq, Gemini, OpenRouter', () => {
  const { ai } = loadConfig({ OPENROUTER_API_KEY: 'o', GROQ_API_KEY: 'g', GEMINI_API_KEY: 'm' });
  const providers = modelsFrom(ai).map((m) => m.provider);
  expect([...new Set(providers)]).toEqual(['groq', 'gemini', 'openrouter']);
  const some = loadConfig({ GEMINI_API_KEY: 'm', GEMINI_MODELS: 'one, two' });
  expect(modelsFrom(some.ai).map((m) => m.model)).toEqual(['one', 'two']);
});
