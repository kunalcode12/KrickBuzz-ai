import type { ModelSpec } from './models';

export interface PromptMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface CallOptions {
  messages: PromptMessage[];
  maxTokens: number;
  temperature: number;
  signal: AbortSignal;
}

export class AiError extends Error {
  constructor(
    message: string,
    readonly status?: number,
    readonly retryAfterMs?: number,
  ) {
    super(message);
    this.name = 'AiError';
  }
}

/** The text ends too early, maybe in the middle of a number. The next try is mostly fine. */
export class CutOffError extends AiError {
  constructor(ending: string) {
    super(`The text was cut off: ${ending}`);
    this.name = 'CutOffError';
  }
}

/** Reads "data: ..." lines from a server-sent event stream. */
async function* readEvents(body: ReadableStream<Uint8Array>): AsyncGenerator<string> {
  const decoder = new TextDecoder();
  let pending = '';
  for await (const bytes of body) {
    pending += decoder.decode(bytes, { stream: true });
    const lines = pending.split('\n');
    pending = lines.pop() ?? '';
    for (const line of lines) if (line.startsWith('data:')) yield line.slice(5).trim();
  }
  if (pending.startsWith('data:')) yield pending.slice(5).trim();
}

async function failure(response: Response): Promise<AiError> {
  const body = (await response.text().catch(() => '')).slice(0, 300);
  const seconds = Number(response.headers.get('retry-after'));
  return new AiError(
    `${response.status} ${body}`,
    response.status,
    seconds > 0 ? seconds * 1000 : undefined,
  );
}

function post(spec: ModelSpec, options: CallOptions, extras: object): Promise<Response> {
  const { messages, maxTokens, temperature, signal } = options;
  return fetch(`${spec.baseUrl}/chat/completions`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${spec.key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: spec.model,
      messages,
      temperature,
      max_tokens: maxTokens,
      stream: true,
      ...extras,
    }),
    signal,
  });
}

/**
 * Calls one model and yields its text as it is written. Groq, Gemini and OpenRouter all speak the
 * OpenAI format, so one client covers the three of them.
 */
export async function* streamChat(
  spec: ModelSpec,
  options: CallOptions,
  onHeaders?: (headers: Headers) => void,
): AsyncGenerator<string> {
  let response = await post(spec, options, spec.extras);
  // A model that does not know the reasoning switch says 400. It works fine without it.
  if (response.status === 400 && Object.keys(spec.extras).length > 0) {
    await response.body?.cancel();
    response = await post(spec, options, {});
  }
  onHeaders?.(response.headers);
  if (!response.ok || !response.body) throw await failure(response);

  // Now and then Gemini hangs up in the middle of a word. Only a missing ending gives that away.
  let ending: string | undefined;
  for await (const data of readEvents(response.body)) {
    if (data === '[DONE]') {
      ending ??= 'stop';
      break;
    }
    const chunk = JSON.parse(data) as {
      error?: { message?: string; code?: number };
      choices?: { delta?: { content?: string | null }; finish_reason?: string | null }[];
    };
    if (chunk.error) throw new AiError(chunk.error.message ?? 'Stream failed', chunk.error.code);
    const [choice] = chunk.choices ?? [];
    const text = choice?.delta?.content;
    if (text) yield text.replace(/[\u00a0\u202f]/g, ' ').replace(/[\u2010\u2011]/g, '-');
    ending = choice?.finish_reason ?? ending;
  }
  if (ending !== 'stop') throw new CutOffError(ending ?? 'no ending');
}
