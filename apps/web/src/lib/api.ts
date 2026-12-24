import type { ApiErrorBody } from '@krikbuzz/shared';
import { useSession } from '@/features/auth/session';
import { abortAfter } from './abort';
import { API_URL } from './env';

/** Every failed call ends up as one of these, so screens only have to handle one kind of error. */
export class ApiError extends Error {
  override readonly name = 'ApiError';

  constructor(
    /** The HTTP status, or 0 when the server could not be reached at all. */
    readonly status: number,
    readonly code: string,
    message: string,
    readonly fields: Record<string, string> = {},
    readonly retryAfter = 0,
  ) {
    super(message);
  }
}

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
  /** Sent as JSON, or as it is when it is a file. */
  body?: unknown;
  headers?: Record<string, string>;
  signal?: AbortSignal;
  /** Long by default: a server that was asleep needs up to a minute to answer the first call. */
  timeoutMs?: number;
}

async function readError(response: Response): Promise<ApiError> {
  const body = (await response.json().catch(() => null)) as ApiErrorBody | null;
  const retryAfter = Number(response.headers.get('retry-after')) || 0;
  if (body?.error) {
    const { code, message, fields } = body.error;
    return new ApiError(response.status, code, message, fields, retryAfter);
  }
  return new ApiError(
    response.status,
    'UNEXPECTED',
    'The server had a problem. Try again in a moment.',
  );
}

/** Calls the API and returns the raw response. Throws an ApiError for anything but a 2xx. */
export async function request(path: string, options: RequestOptions = {}): Promise<Response> {
  const { method = 'GET', body, headers = {}, signal, timeoutMs = 75_000 } = options;
  const { token, signOut } = useSession.getState();
  const limit = abortAfter(timeoutMs, signal);
  const isFile = body instanceof Blob;

  let response: Response;
  try {
    response = await fetch(API_URL + path, {
      method,
      headers: {
        ...(body !== undefined && { 'Content-Type': isFile ? body.type : 'application/json' }),
        ...(token && { Authorization: `Bearer ${token}` }),
        ...headers,
      },
      body: body === undefined || isFile ? body : JSON.stringify(body),
      signal: limit,
    });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw limit.aborted
      ? new ApiError(0, 'TIMEOUT', 'The server took too long to answer. Try again.')
      : new ApiError(0, 'UNREACHABLE', "Can't reach the server. Check your connection.");
  }

  if (response.ok) return response;
  // The token ran out or the account is gone. Signing out lets the screen offer a fresh sign-in.
  if (response.status === 401 && token) signOut();
  throw await readError(response);
}

export async function api<T>(path: string, options?: RequestOptions): Promise<T> {
  const response = await request(path, options);
  return (response.status === 204 ? undefined : await response.json()) as T;
}

export const errorText = (error: unknown) =>
  error instanceof ApiError ? error.message : 'Something went wrong. Try again.';
