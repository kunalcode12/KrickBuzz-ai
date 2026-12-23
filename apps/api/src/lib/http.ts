import type { ApiErrorBody } from '@krikbuzz/shared';
import type { ErrorRequestHandler, Request, RequestHandler } from 'express';
import type { z } from 'zod';
import { AppError, PG_FOREIGN_KEY_VIOLATION, pgErrorCode, unauthorized } from './errors';
import type { Logger } from './logger';

/** Validates input and reports every problem next to the field it belongs to. */
export function parse<T extends z.ZodType>(schema: T, input: unknown): z.infer<T> {
  const result = schema.safeParse(input ?? {});
  if (result.success) return result.data;
  const fields: Record<string, string> = {};
  for (const issue of result.error.issues) {
    fields[issue.path.join('.') || 'body'] ??= issue.message;
  }
  throw new AppError(400, 'INVALID_INPUT', Object.values(fields)[0] ?? 'Invalid input', { fields });
}

/** On Render every request comes through Cloudflare, which puts the real address in this header. */
export const clientIp = (req: Request): string =>
  (process.env.RENDER && req.get('cf-connecting-ip')) || req.ip || 'unknown';

export function requestLog(log: Logger): RequestHandler {
  return (req, res, next) => {
    const startedAt = performance.now();
    res.on('finish', () => {
      const ms = Math.round(performance.now() - startedAt);
      const level = res.statusCode >= 500 ? 'error' : ms > 2000 ? 'warn' : 'debug';
      log[level]({ method: req.method, path: req.path, status: res.statusCode, ms }, 'request');
    });
    next();
  };
}

function toAppError(error: unknown): AppError | null {
  if (error instanceof AppError) return error;
  // The token is valid but the account behind it is gone.
  if (pgErrorCode(error) === PG_FOREIGN_KEY_VIOLATION) return unauthorized('Log in again');
  // Raised by Express for bad JSON, bodies that are too large and malformed URLs.
  if (error instanceof Error && 'status' in error && typeof error.status === 'number') {
    if (error.status === 413) return new AppError(413, 'TOO_LARGE', 'That request is too large');
    if (error.status < 500) {
      return new AppError(error.status, 'BAD_REQUEST', 'That request could not be read');
    }
  }
  return null;
}

export function errorHandler(log: Logger): ErrorRequestHandler {
  return (error, req, res, next) => {
    if (res.headersSent) return next(error);
    const known = toAppError(error);
    if (!known) log.error({ err: error, method: req.method, path: req.path }, 'Request failed');
    const { status, code, message, fields, retryAfterMs } =
      known ?? new AppError(500, 'INTERNAL', 'Something went wrong on our side. Try again.');
    if (retryAfterMs !== undefined) res.set('Retry-After', String(Math.ceil(retryAfterMs / 1000)));
    const body: ApiErrorBody = { error: { code, message, fields } };
    res.status(status).json(body);
  };
}
