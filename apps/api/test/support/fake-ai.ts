import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { ModelSpec, ProviderId } from '../../src/ai/models';
import type { PromptMessage } from '../../src/ai/openai-client';

export interface AiCall {
  provider: ProviderId;
  body: { model: string; messages: PromptMessage[]; [key: string]: unknown };
}

/** What a fake model does with a request. */
export type AiReply =
  | string
  | { status: number; retryAfter?: number }
  | { say: string; thenBreak: true }
  /** Ends the text too early: without a word about it, or because it got too long. */
  | { say: string; cutOff: 'silently' | 'length' }
  | { silence: true };

/** A server that speaks the OpenAI streaming format and does whatever a test tells it to. */
export async function startFakeAi(reply: (call: AiCall) => AiReply) {
  const calls: AiCall[] = [];
  const server = createServer((req, res) => {
    let raw = '';
    req.on('data', (chunk) => (raw += chunk));
    req.on('end', () => {
      const provider = req.url!.split('/')[1] as ProviderId;
      const call: AiCall = { provider, body: JSON.parse(raw) };
      calls.push(call);
      const answer = reply(call);

      if (typeof answer === 'object' && 'silence' in answer) return;
      if (typeof answer === 'object' && 'status' in answer) {
        const headers = answer.retryAfter ? { 'retry-after': String(answer.retryAfter) } : {};
        res.writeHead(answer.status, headers).end('{"error":{"message":"no"}}');
        return;
      }
      res.writeHead(200, { 'Content-Type': 'text/event-stream' });
      const text = typeof answer === 'string' ? answer : answer.say;
      res.write(': keep-alive comment, as OpenRouter sends\n\n');
      // Small, uneven pieces, so a chunk can end in the middle of a word or a number.
      for (let i = 0; i < text.length; i += 7) {
        const content = text.slice(i, i + 7);
        res.write(`data: ${JSON.stringify({ choices: [{ delta: { content } }] })}\n\n`);
      }
      const ending = (reason: string) =>
        `data: ${JSON.stringify({ choices: [{ delta: {}, finish_reason: reason }] })}\n\ndata: [DONE]\n\n`;
      if (typeof answer === 'string') res.end(ending('stop'));
      else if ('thenBreak' in answer) setTimeout(() => res.destroy(), 20);
      else res.end(answer.cutOff === 'length' ? ending('length') : undefined);
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

  const model = (provider: ProviderId, overrides: Partial<ModelSpec> = {}): ModelSpec => ({
    provider,
    model: `${provider}-model`,
    baseUrl: `${url}/${provider}`,
    key: 'test-key',
    perMinute: 100,
    perDay: 1000,
    timeZone: 'UTC',
    extras: {},
    ...overrides,
  });

  return {
    calls,
    model,
    models: [model('groq'), model('gemini'), model('openrouter')],
    close: () => {
      server.closeAllConnections();
      return new Promise<void>((resolve) => server.close(() => resolve()));
    },
  };
}
