import { afterEach, expect, it, vi } from 'vitest';
import { AbuseJudge } from '../src/ai/abuse-judge';
import type { AiGateway } from '../src/ai/gateway';
import { createLogger } from '../src/lib/logger';

const log = createLogger({ env: 'test', logLevel: 'silent' });
const gemini = { key: 'a-key', perDay: 100, models: [], moderationModel: 'a-judge' };

const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });
const verdict = (probability: number) =>
  reply(200, { answers: { abusive: { noul: probability } } });

afterEach(() => vi.unstubAllGlobals());

/** Google gives these replies in turn. The chat model calls everything fine. */
function start(...replies: Response[]) {
  const google = vi.fn(async () => replies.shift()!);
  vi.stubGlobal('fetch', google);
  const chatModel = vi.fn(async () => ({ text: 'OK', model: 'groq/a-model' }));
  const gateway = { complete: chatModel } as unknown as AiGateway;
  return { judge: new AbuseJudge(gemini, gateway, log), google, chatModel };
}

it('follows the decision model', async () => {
  const { judge, chatModel } = start(verdict(0.97), verdict(0.05));
  expect(await judge.isAbusive('I know where you live')).toBe(true);
  expect(await judge.isAbusive('What a killer shot')).toBe(false);
  expect(chatModel).not.toHaveBeenCalled();
});

it('takes a message that Google refuses to read for abuse, and goes on asking Google', async () => {
  const blocked = reply(400, { error: { message: 'Input blocked: it contains sensitive words' } });
  const { judge, google, chatModel } = start(blocked, verdict(0.05));
  expect(await judge.isAbusive('something vile')).toBe(true);
  expect(await judge.isAbusive('Is the umpire blind?')).toBe(false);
  expect(google).toHaveBeenCalledTimes(2);
  expect(chatModel).not.toHaveBeenCalled();
});

it('lets a chat model decide for a while when Google is down', async () => {
  const { judge, google, chatModel } = start(reply(500, { error: { message: 'Internal' } }));
  expect(await judge.isAbusive('What a killer shot')).toBe(false);
  expect(await judge.isAbusive('Is the umpire blind?')).toBe(false);
  expect(google).toHaveBeenCalledTimes(1);
  expect(chatModel).toHaveBeenCalledTimes(2);
});
