import type { Logger } from './logger';

const EVERY_MS = 5 * 60_000;
const TIMEOUT_MS = 60_000;

/**
 * Render's free plan puts a server to sleep after 15 minutes without a request, and the match would
 * stand still. Fans who only watch don't send any. So the server calls its own address from outside,
 * often enough that one or two calls may get lost.
 */
export function stayAwake(address: string, log: Logger): void {
  const call = () =>
    fetch(`${address}/api/health`, { method: 'HEAD', signal: AbortSignal.timeout(TIMEOUT_MS) });
  setInterval(() => {
    call().catch((error: unknown) => log.warn({ err: error }, 'Could not reach itself'));
  }, EVERY_MS).unref();
}
