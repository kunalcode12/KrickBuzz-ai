import type { ModelStatus } from '@krikbuzz/shared';
import type { Logger } from '../lib/logger';
import type { ProviderId } from './models';
import { AiError, CutOffError, streamChat, type PromptMessage } from './openai-client';
import type { ModelQuota } from './quota';

export interface AiRequest {
  messages: PromptMessage[];
  maxTokens: number;
  temperature?: number;
  /** Providers in the order to try them. */
  order: ProviderId[];
  /** Background work leaves part of the daily quota for people who are waiting. */
  background?: boolean;
  /** Give up on a model that stays silent for this long and move to the next one. */
  silenceMs?: number;
  /** Give up altogether after this long. */
  deadlineMs?: number;
}

export type AiStreamEvent =
  | { type: 'text'; text: string }
  /** The model failed halfway. Throw away what it wrote, the next one starts from the beginning. */
  | { type: 'restart' }
  | { type: 'end'; model: string };

export class AiUnavailableError extends Error {
  constructor() {
    super('No AI model could answer');
    this.name = 'AiUnavailableError';
  }
}

const SILENCE_MS = 4_000;
const DEADLINE_MS = 12_000;

/** How long to leave a model alone after a failure. */
const PAUSE = {
  busy: 60_000,
  broken: 30_000,
  badKey: 10 * 60_000,
  missingModel: 60 * 60_000,
};

/**
 * One door to all AI providers. Each request carries the whole conversation, so when a model hits
 * its limit or breaks, the next one can take over without losing any context.
 */
export class AiGateway {
  constructor(
    private readonly quotas: ModelQuota[],
    private readonly log: Logger,
  ) {}

  /** True if at least one model could take a request right now. */
  isAvailable(background = false): boolean {
    return this.quotas.some((q) => q.hasRoom(background));
  }

  /** The share of today's background budget that is left, from 0 to 1. */
  get dailyBudgetLeft(): number {
    const limit = this.quotas.reduce((sum, q) => sum + q.spec.perDay, 0);
    const left = this.quotas.reduce((sum, q) => sum + q.left * q.spec.perDay, 0);
    return limit === 0 ? 0 : left / limit;
  }

  status(): ModelStatus[] {
    return this.quotas.map((q) => ({
      model: q.id,
      usedToday: q.used,
      perDay: q.spec.perDay,
      paused: q.pausedUntil > Date.now(),
    }));
  }

  async complete(request: AiRequest): Promise<{ text: string; model: string }> {
    let text = '';
    for await (const event of this.stream(request)) {
      if (event.type === 'text') text += event.text;
      else if (event.type === 'restart') text = '';
      else return { text, model: event.model };
    }
    throw new AiUnavailableError();
  }

  async *stream(request: AiRequest): AsyncGenerator<AiStreamEvent> {
    const deadline = AbortSignal.timeout(request.deadlineMs ?? DEADLINE_MS);
    for (const provider of request.order) {
      for (const quota of this.quotas) {
        if (quota.spec.provider !== provider) continue;
        if (deadline.aborted) throw new AiUnavailableError();
        if (!quota.hasRoom(request.background ?? false)) continue;

        let wrote = false;
        try {
          for await (const text of this.call(quota, request, deadline)) {
            wrote = true;
            yield { type: 'text', text };
          }
          if (!wrote) throw new AiError('The model returned nothing');
          yield { type: 'end', model: quota.id };
          return;
        } catch (error) {
          this.backOff(quota, error);
          if (wrote) yield { type: 'restart' };
        }
      }
    }
    throw new AiUnavailableError();
  }

  private async *call(
    quota: ModelQuota,
    request: AiRequest,
    deadline: AbortSignal,
  ): AsyncGenerator<string> {
    const silence = new AbortController();
    const listen = () =>
      setTimeout(
        () => silence.abort(new AiError('No answer in time')),
        request.silenceMs ?? SILENCE_MS,
      );
    let timer = listen();
    quota.countRequest();
    try {
      const stream = streamChat(
        quota.spec,
        {
          messages: request.messages,
          maxTokens: request.maxTokens,
          temperature: request.temperature ?? 0.3,
          signal: AbortSignal.any([deadline, silence.signal]),
        },
        (headers) => quota.correctFrom(headers),
      );
      for await (const text of stream) {
        clearTimeout(timer);
        timer = listen();
        yield text;
      }
    } finally {
      clearTimeout(timer);
    }
  }

  private backOff(quota: ModelQuota, error: unknown): void {
    const status = error instanceof AiError ? error.status : undefined;
    const message = error instanceof Error ? error.message : String(error);
    this.log.warn({ model: quota.id, status, reason: message }, 'AI model failed, trying the next');

    if (error instanceof CutOffError) return;
    if (status === 429) {
      quota.pause((error as AiError).retryAfterMs ?? PAUSE.busy);
      return;
    }
    if (status === 404) {
      quota.pause(PAUSE.missingModel);
      return;
    }
    if (status === 503) {
      quota.pause(PAUSE.broken);
      return;
    }
    // Anything else is about the provider, not the model, so its other models would fail too.
    const pause = status === 401 || status === 403 ? PAUSE.badKey : PAUSE.broken;
    for (const other of this.quotas) {
      if (other.spec.provider === quota.spec.provider) other.pause(pause);
    }
  }
}
