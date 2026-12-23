import { randomUUID } from 'node:crypto';
import type { Redis } from 'ioredis';
import type { Logger } from './logger';

export interface Verdict {
  allowed: boolean;
  retryAfterMs: number;
}

/** A sliding window: at most `limit` hits in any stretch of `windowMs`. */
export interface RateLimiter {
  hit(key: string, limit: number, windowMs: number): Promise<Verdict>;
}

const SWEEP_MS = 60_000;

export class MemoryRateLimiter implements RateLimiter {
  private readonly windows = new Map<string, { hits: number[]; windowMs: number }>();

  constructor() {
    setInterval(() => this.sweep(), SWEEP_MS).unref();
  }

  async hit(key: string, limit: number, windowMs: number): Promise<Verdict> {
    const verdict = this.peek(key, limit, windowMs);
    if (verdict.allowed) this.windows.get(key)!.hits.push(Date.now());
    return verdict;
  }

  /** Checks without counting. */
  peek(key: string, limit: number, windowMs: number): Verdict {
    const now = Date.now();
    const hits = this.windows.get(key)?.hits.filter((at) => at > now - windowMs) ?? [];
    this.windows.set(key, { hits, windowMs });
    if (hits.length < limit) return { allowed: true, retryAfterMs: 0 };
    return { allowed: false, retryAfterMs: hits[0]! + windowMs - now };
  }

  private sweep(): void {
    const now = Date.now();
    for (const [key, { hits, windowMs }] of this.windows) {
      if ((hits.at(-1) ?? 0) <= now - windowMs) this.windows.delete(key);
    }
  }
}

/** Shared by every server through Redis. If Redis is down, each server counts for itself. */
export class RedisRateLimiter implements RateLimiter {
  private readonly fallback = new MemoryRateLimiter();

  constructor(
    private readonly redis: Redis,
    private readonly log: Logger,
  ) {}

  async hit(key: string, limit: number, windowMs: number): Promise<Verdict> {
    try {
      return await this.hitRedis(`krikbuzz:limit:${key}`, limit, windowMs);
    } catch (error) {
      this.log.warn({ err: error }, 'Rate limit fell back to memory');
      return this.fallback.hit(key, limit, windowMs);
    }
  }

  private async hitRedis(key: string, limit: number, windowMs: number): Promise<Verdict> {
    const now = Date.now();
    const member = `${now}:${randomUUID()}`;
    // The hit is added before counting, all in one transaction, so two servers cannot both let the
    // last allowed message through.
    const replies = await this.redis
      .multi()
      .zremrangebyscore(key, 0, now - windowMs)
      .zadd(key, now, member)
      .zcard(key)
      .zrange(key, 0, 0, 'WITHSCORES')
      .pexpire(key, windowMs)
      .exec();
    if (!replies) throw new Error('Redis transaction was discarded');
    for (const [error] of replies) if (error) throw error;

    const count = Number(replies[2]![1]);
    if (count <= limit) return { allowed: true, retryAfterMs: 0 };
    await this.redis.zrem(key, member);
    const [, oldest] = replies[3]![1] as [string, string];
    return { allowed: false, retryAfterMs: Math.max(1, Number(oldest) + windowMs - now) };
  }
}
