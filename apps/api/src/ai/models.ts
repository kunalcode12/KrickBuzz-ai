import type { Config } from '../config';

export type ProviderId = 'groq' | 'gemini' | 'openrouter';

export interface ModelSpec {
  provider: ProviderId;
  model: string;
  baseUrl: string;
  key: string;
  perMinute: number;
  perDay: number;
  /** The daily quota resets at midnight here. */
  timeZone: string;
  /** Keeps reasoning models from thinking for seconds before the first word. */
  extras: Record<string, unknown>;
}

const PROVIDERS = {
  groq: {
    baseUrl: 'https://api.groq.com/openai/v1',
    perMinute: 10,
    timeZone: 'UTC',
  },
  gemini: {
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    perMinute: 15,
    timeZone: 'America/Los_Angeles',
  },
  openrouter: {
    baseUrl: 'https://openrouter.ai/api/v1',
    perMinute: 20,
    timeZone: 'UTC',
  },
} satisfies Record<ProviderId, Pick<ModelSpec, 'baseUrl' | 'perMinute' | 'timeZone'>>;

function extrasFor(provider: ProviderId, model: string): Record<string, unknown> {
  if (provider === 'gemini') return { reasoning_effort: 'minimal' };
  if (provider === 'openrouter') return { reasoning: { effort: 'low', exclude: true } };
  if (model.includes('gpt-oss')) return { reasoning_effort: 'low', include_reasoning: false };
  if (model.includes('qwen')) return { reasoning_effort: 'none' };
  return {};
}

/** Every model we have a key for, in the order Groq, Gemini, OpenRouter. */
export function modelsFrom(config: Config['ai']): ModelSpec[] {
  return (['groq', 'gemini', 'openrouter'] as const).flatMap((provider) => {
    const { key, models, perDay } = config[provider];
    if (!key) return [];
    return models.map((model) => ({
      provider,
      model,
      key,
      perDay,
      ...PROVIDERS[provider],
      extras: extrasFor(provider, model),
    }));
  });
}
