/** An error that is safe to show to the caller, with the HTTP status it should produce. */
export class AppError extends Error {
  readonly fields?: Record<string, string>;
  readonly retryAfterMs?: number;

  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    extra: { fields?: Record<string, string>; retryAfterMs?: number } = {},
  ) {
    super(message);
    this.name = 'AppError';
    this.fields = extra.fields;
    this.retryAfterMs = extra.retryAfterMs;
  }
}

export const unauthorized = (message = 'Log in to do that') =>
  new AppError(401, 'UNAUTHORIZED', message);

export const forbidden = (message = 'Only an admin can do that') =>
  new AppError(403, 'FORBIDDEN', message);

export const notFound = (what: string) => new AppError(404, 'NOT_FOUND', `${what} not found`);

export const conflict = (code: string, message: string) => new AppError(409, code, message);

export const tooMany = (message: string, retryAfterMs: number) =>
  new AppError(429, 'RATE_LIMITED', message, { retryAfterMs });

/** Postgres error codes we turn into friendly answers. */
export const PG_UNIQUE_VIOLATION = '23505';
export const PG_FOREIGN_KEY_VIOLATION = '23503';

/** Drizzle wraps driver errors, so the Postgres code can sit on the error or on its cause. */
export function pgErrorCode(error: unknown): string | undefined {
  for (let e = error; e instanceof Error; e = e.cause) {
    if ('code' in e && typeof e.code === 'string') return e.code;
  }
  return undefined;
}
