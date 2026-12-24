import { and, inArray, lt, sql } from 'drizzle-orm';
import type { Database } from '../db/client';
import { aiUsage } from '../db/schema';
import type { Logger } from '../lib/logger';
import type { ModelSpec } from './models';

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const SAVE_EVERY_MS = 15_000;

/** Work nobody is waiting for stops here, so the rest of the day's quota is left for questions. */
const BACKGROUND_SHARE = 0.7;

const dayIn = (timeZone: string) => new Intl.DateTimeFormat('en-CA', { timeZone }).format();

/** Counts the requests sent to one model and remembers when it asked us to back off. */
export class ModelQuota {
  used = 0;
  day: string;
  pausedUntil = 0;
  changed = false;
  private recent: number[] = [];

  constructor(readonly spec: ModelSpec) {
    this.day = dayIn(spec.timeZone);
  }

  get id(): string {
    return `${this.spec.provider}/${this.spec.model}`;
  }

  hasRoom(background: boolean): boolean {
    this.startNewDay();
    const now = Date.now();
    this.recent = this.recent.filter((at) => at > now - MINUTE);
    const daily = background ? this.spec.perDay * BACKGROUND_SHARE : this.spec.perDay;
    // Two requests a minute are kept free for people when background work is running.
    const perMinute = background ? this.spec.perMinute - 2 : this.spec.perMinute;
    return now >= this.pausedUntil && this.used < daily && this.recent.length < perMinute;
  }

  /** Between 0 and 1. */
  get left(): number {
    this.startNewDay();
    return Math.max(0, 1 - this.used / this.spec.perDay);
  }

  countRequest(): void {
    this.startNewDay();
    this.recent.push(Date.now());
    this.used++;
    this.changed = true;
  }

  /** Groq reports how many requests are left today, which is more reliable than our own count. */
  correctFrom(headers: Headers): void {
    const limit = Number(headers.get('x-ratelimit-limit-requests') ?? NaN);
    const remaining = Number(headers.get('x-ratelimit-remaining-requests') ?? NaN);
    if (limit !== this.spec.perDay || !Number.isFinite(remaining)) return;
    this.used = Math.max(this.used, limit - remaining);
    this.changed = true;
  }

  pause(ms: number): void {
    this.pausedUntil = Math.max(this.pausedUntil, Date.now() + ms);
  }

  private startNewDay(): void {
    const today = dayIn(this.spec.timeZone);
    if (today === this.day) return;
    this.day = today;
    this.used = 0;
  }
}

/** Keeps the counts in Postgres, so a restart does not make us think the quota is untouched. */
export class QuotaStore {
  private timer: NodeJS.Timeout | null = null;

  constructor(
    private readonly db: Database,
    private readonly quotas: ModelQuota[],
    private readonly log: Logger,
  ) {}

  async load(): Promise<void> {
    if (this.quotas.length === 0) return;
    const ids = this.quotas.map((q) => q.id);
    const days = [...new Set(this.quotas.map((q) => q.day))];
    const rows = await this.db
      .select()
      .from(aiUsage)
      .where(and(inArray(aiUsage.model, ids), inArray(aiUsage.day, days)));
    for (const quota of this.quotas) {
      const row = rows.find((r) => r.model === quota.id && r.day === quota.day);
      if (row) quota.used = row.requests;
    }
    this.timer = setInterval(() => void this.save(), SAVE_EVERY_MS);
    const lastWeek = new Date(Date.now() - 7 * DAY).toISOString().slice(0, 10);
    await this.db.delete(aiUsage).where(lt(aiUsage.day, lastWeek));
  }

  async save(): Promise<void> {
    const changed = this.quotas.filter((q) => q.changed);
    try {
      for (const quota of changed) {
        quota.changed = false;
        const { day, id: model, used: requests } = quota;
        await this.db
          .insert(aiUsage)
          .values({ day, model, requests })
          .onConflictDoUpdate({
            target: [aiUsage.day, aiUsage.model],
            set: { requests: sql`greatest(${aiUsage.requests}, ${requests})` },
          });
      }
    } catch (error) {
      this.log.warn({ err: error }, 'Could not save AI usage');
    }
  }

  async close(): Promise<void> {
    if (this.timer) clearInterval(this.timer);
    await this.save();
  }
}
