import { afterEach, describe, expect, it } from 'vitest';
import { AiGateway, AiUnavailableError, type AiRequest } from '../src/ai/gateway';
import type { ModelSpec } from '../src/ai/models';
import { ModelQuota } from '../src/ai/quota';
import { createLogger } from '../src/lib/logger';
import { startFakeAi, type AiCall, type AiReply } from './support/fake-ai';

let fake: Awaited<ReturnType<typeof startFakeAi>>;
afterEach(() => fake.close());

const log = createLogger({ env: 'test', logLevel: 'silent' });

async function gatewayFor(
  reply: (call: AiCall) => AiReply,
  models: (make: typeof fake.model) => ModelSpec[] = (make) => [
    make('groq'),
    make('gemini'),
    make('openrouter'),
  ],
) {
  fake = await startFakeAi(reply);
  const quotas = models(fake.model).map((spec) => new ModelQuota(spec));
  return { gateway: new AiGateway(quotas, log), quotas };
}

const request: AiRequest = {
  messages: [
    { role: 'system', content: 'Rules' },
    { role: 'user', content: 'Who is the top scorer?' },
    { role: 'assistant', content: 'Rohan Varkey.' },
    { role: 'user', content: 'And his strike rate?' },
  ],
  maxTokens: 100,
  order: ['groq', 'gemini', 'openrouter'],
};

async function collect(gateway: AiGateway, overrides: Partial<AiRequest> = {}) {
  const events = [];
  for await (const event of gateway.stream({ ...request, ...overrides })) events.push(event);
  return events;
}
const textOf = (events: Awaited<ReturnType<typeof collect>>) =>
  events.map((e) => (e.type === 'text' ? e.text : e.type === 'restart' ? '|' : '')).join('');

describe('failover', () => {
  it('uses Groq first', async () => {
    const { gateway } = await gatewayFor(({ provider }) => `Hello from ${provider}`);
    expect(await gateway.complete(request)).toEqual({
      text: 'Hello from groq',
      model: 'groq/groq-model',
    });
  });

  it('moves to Gemini, then OpenRouter, and hands over the whole conversation', async () => {
    const { gateway } = await gatewayFor(({ provider }) => {
      if (provider === 'groq') return { status: 429, retryAfter: 30 };
      if (provider === 'gemini') return { status: 503 };
      return 'Hello from openrouter';
    });
    const { model } = await gateway.complete(request);
    expect(model).toBe('openrouter/openrouter-model');
    expect(fake.calls.map((c) => c.provider)).toEqual(['groq', 'gemini', 'openrouter']);
    for (const { body } of fake.calls) expect(body.messages).toEqual(request.messages);
  });

  it('leaves a model alone for as long as it asked', async () => {
    const { gateway, quotas } = await gatewayFor(({ provider }) =>
      provider === 'groq' ? { status: 429, retryAfter: 30 } : 'Hi',
    );
    await gateway.complete(request);
    await gateway.complete(request);
    expect(fake.calls.map((c) => c.provider)).toEqual(['groq', 'gemini', 'gemini']);
    const wait = quotas[0]!.pausedUntil - Date.now();
    expect(wait).toBeGreaterThan(28_000);
    expect(wait).toBeLessThanOrEqual(30_000);
  });

  it('starts over when a model breaks off in the middle of an answer', async () => {
    const { gateway } = await gatewayFor(({ provider }) =>
      provider === 'groq'
        ? { say: 'Rohan Varkey has made', thenBreak: true }
        : 'He strikes at 133.33.',
    );
    const events = await collect(gateway);
    expect(textOf(events)).toBe('Rohan Varkey has made|He strikes at 133.33.');
    expect(events.at(-1)).toEqual({ type: 'end', model: 'gemini/gemini-model' });
    expect((await gateway.complete(request)).text).toBe('He strikes at 133.33.');
  });

  it.each(['silently', 'length'] as const)(
    'does not take half a number for the answer when a text is cut off (%s)',
    async (cutOff) => {
      const { gateway, quotas } = await gatewayFor(({ provider }) =>
        provider === 'groq' ? { say: 'They need 10', cutOff } : 'They need 103 runs.',
      );
      const events = await collect(gateway);
      expect(textOf(events)).toBe('They need 10|They need 103 runs.');
      expect(events.at(-1)).toEqual({ type: 'end', model: 'gemini/gemini-model' });
      // It is rare, so the model gets the next question again.
      expect(quotas[0]!.pausedUntil).toBeLessThanOrEqual(Date.now());
    },
  );

  it('does not wait for a model that says nothing', async () => {
    const { gateway } = await gatewayFor(({ provider }) =>
      provider === 'groq' ? { silence: true } : 'Quick answer',
    );
    const startedAt = performance.now();
    const events = await collect(gateway, { silenceMs: 150 });
    expect(textOf(events)).toBe('Quick answer');
    expect(performance.now() - startedAt).toBeLessThan(1_000);
  });

  it('tries the next Groq model when one runs out, before leaving Groq', async () => {
    const { gateway } = await gatewayFor(
      ({ body }) => (body.model === 'big' ? { status: 429 } : `Hi from ${body.model}`),
      (make) => [make('groq', { model: 'big' }), make('groq', { model: 'small' }), make('gemini')],
    );
    expect((await gateway.complete(request)).model).toBe('groq/small');
  });

  it('skips all of a provider when its key is wrong', async () => {
    const { gateway } = await gatewayFor(
      ({ provider }) => (provider === 'groq' ? { status: 401 } : 'Hi'),
      (make) => [make('groq', { model: 'a' }), make('groq', { model: 'b' }), make('gemini')],
    );
    expect((await gateway.complete(request)).model).toBe('gemini/gemini-model');
    expect(fake.calls.map((c) => c.provider)).toEqual(['groq', 'gemini']);
  });

  it('stays with a provider when only one of its models is overloaded', async () => {
    const { gateway } = await gatewayFor(
      ({ body }) => (body.model === 'busy' ? { status: 503 } : 'Hi'),
      (make) => [make('groq', { model: 'busy' }), make('groq', { model: 'free' }), make('gemini')],
    );
    expect((await gateway.complete(request)).model).toBe('groq/free');
  });

  it('writes the special hyphens and spaces some models use as ordinary ones', async () => {
    const { gateway } = await gatewayFor(() => 'A 50\u2011run stand off 30\u202fballs');
    expect((await gateway.complete(request)).text).toBe('A 50-run stand off 30 balls');
  });

  it('repeats a request without the extras when a model does not know them', async () => {
    const { gateway } = await gatewayFor(
      ({ body }) => (body.reasoning_effort ? { status: 400 } : 'Fine'),
      (make) => [make('gemini', { extras: { reasoning_effort: 'minimal' } })],
    );
    expect((await gateway.complete(request)).text).toBe('Fine');
    expect(fake.calls).toHaveLength(2);
  });

  it('says so when nobody can answer', async () => {
    const { gateway } = await gatewayFor(() => ({ status: 500 }));
    await expect(gateway.complete(request)).rejects.toThrow(AiUnavailableError);
    expect(gateway.isAvailable()).toBe(false);
  });
});

describe('quotas', () => {
  it('stops before the daily limit and keeps a share for people who are waiting', async () => {
    const { gateway } = await gatewayFor(
      () => 'Hi',
      (make) => [make('groq', { perDay: 10 })],
    );
    const background = { ...request, background: true };
    for (let i = 0; i < 7; i++) await gateway.complete(background);
    await expect(gateway.complete(background)).rejects.toThrow(AiUnavailableError);
    for (let i = 0; i < 3; i++) await gateway.complete(request);
    await expect(gateway.complete(request)).rejects.toThrow(AiUnavailableError);
    expect(fake.calls).toHaveLength(10);
    expect(gateway.dailyBudgetLeft).toBe(0);
  });

  it('respects the limit per minute', async () => {
    const { gateway } = await gatewayFor(
      ({ provider }) => `Hi from ${provider}`,
      (make) => [make('groq', { perMinute: 2 }), make('gemini')],
    );
    const models = [];
    for (let i = 0; i < 4; i++) models.push((await gateway.complete(request)).model);
    expect(models).toEqual([
      'groq/groq-model',
      'groq/groq-model',
      'gemini/gemini-model',
      'gemini/gemini-model',
    ]);
  });
});
