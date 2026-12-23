import { DrizzleQueryError } from 'drizzle-orm';
import { pino, stdSerializers } from 'pino';
import type { Config } from '../config';

/**
 * The message of a failed query lists its values, such as a fan's email or password hash. The log
 * gets the query and the reason instead.
 */
export function describeError(error: Error): object {
  if (!(error instanceof DrizzleQueryError)) return stdSerializers.err(error);
  const { query, stack = '' } = error;
  const cause: NodeJS.ErrnoException | undefined = error.cause;
  return {
    type: 'FailedQuery',
    message: cause?.message,
    code: cause?.code,
    query,
    stack: stack.slice(stack.indexOf('\n    at ')),
  };
}

export function createLogger(config: Pick<Config, 'env' | 'logLevel'>) {
  return pino({
    level: config.logLevel,
    base: undefined,
    serializers: { err: describeError },
    redact: ['req.headers.authorization', 'password', '*.password'],
    transport:
      config.env === 'development'
        ? { target: 'pino-pretty', options: { translateTime: 'HH:MM:ss', ignore: 'pid,hostname' } }
        : undefined,
  });
}

export type Logger = ReturnType<typeof createLogger>;
