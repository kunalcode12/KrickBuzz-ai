import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useSession } from '@/features/auth/session';
import { api, ApiError, request } from '@/lib/api';

const answer = (status: number, body: object, headers: Record<string, string> = {}) =>
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response(JSON.stringify(body), { status, headers })),
  );

const failure = async (call: Promise<unknown>): Promise<ApiError> => {
  const error = await call.then(
    () => null,
    (reason: unknown) => reason,
  );
  if (!(error instanceof ApiError)) throw new Error('Expected an ApiError');
  return error;
};

const fan = { id: 'fan', name: 'Fan', email: 'f@x.dev', role: 'fan' as const };

beforeEach(() => useSession.setState({ token: 'a-token', user: fan }));

it('sends the token and the body as JSON', async () => {
  answer(200, { ok: true });
  expect(await api('/api/thing', { method: 'POST', body: { a: 1 } })).toEqual({ ok: true });
  const [, init] = vi.mocked(fetch).mock.calls[0]!;
  expect(init).toMatchObject({ method: 'POST', body: '{"a":1}' });
  expect(init?.headers).toMatchObject({
    Authorization: 'Bearer a-token',
    'Content-Type': 'application/json',
  });
});

describe('errors', () => {
  it('carry the message, the fields and the waiting time from the server', async () => {
    const fields = { password: 'Use at least 8 characters' };
    answer(
      429,
      { error: { code: 'RATE_LIMITED', message: 'Slow down', fields } },
      {
        'retry-after': '7',
      },
    );
    expect(await failure(api('/api/thing'))).toMatchObject({
      status: 429,
      code: 'RATE_LIMITED',
      message: 'Slow down',
      fields,
      retryAfter: 7,
    });
  });

  it('stay readable when a proxy answers with something that is not JSON', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('<h1>Bad gateway</h1>', { status: 502 })),
    );
    const error = await failure(api('/api/thing'));
    expect(error).toMatchObject({ status: 502, code: 'UNEXPECTED' });
    expect(error.message).not.toMatch(/<|JSON/);
  });

  it('sign the fan out when the token no longer works, but not after a wrong password', async () => {
    answer(401, { error: { code: 'UNAUTHORIZED', message: 'Sign in again' } });
    await failure(api('/api/thing'));
    expect(useSession.getState().user).toBeNull();

    // Signing in has no token yet, so there is nobody to sign out.
    expect((await failure(api('/api/auth/login', { method: 'POST' }))).status).toBe(401);
  });

  it('tell a slow server from an unreachable one', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('fetch failed')));
    expect((await failure(request('/api/thing'))).code).toBe('UNREACHABLE');

    const neverAnswers = (_url: string, { signal }: RequestInit) =>
      new Promise((_, reject) => {
        signal!.addEventListener('abort', () => reject(signal!.reason as Error));
      });
    vi.stubGlobal('fetch', vi.fn(neverAnswers));
    expect((await failure(request('/api/thing', { timeoutMs: 20 }))).code).toBe('TIMEOUT');

    // Leaving the page is not an error to show, so it stays what it is.
    const left = new AbortController();
    const call = request('/api/thing', { signal: left.signal });
    left.abort();
    await expect(call).rejects.not.toBeInstanceOf(ApiError);
  });
});
