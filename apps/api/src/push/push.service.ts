import { scoreText, surname, type Ball, type InningsState } from '@krikbuzz/shared';
import { eq, gt, lt } from 'drizzle-orm';
import webpush, { WebPushError } from 'web-push';
import type { Config } from '../config';
import type { Database } from '../db/client';
import { pushSubscriptions } from '../db/schema';
import { AppError } from '../lib/errors';
import type { Logger } from '../lib/logger';

const HOUR = 60 * 60_000;
/** Alerts stop two hours after the last visit. The demo match never ends, so it has to stop itself. */
const ACTIVE_FOR_MS = 2 * HOUR;
const AT_ONCE = 20;
/** A wicket alert that arrives a minute late is old news. */
const TTL_SECONDS = 60;

/** The server sends requests to these addresses, so only real push services are accepted. */
const PUSH_SERVICES = [
  'fcm.googleapis.com',
  'push.services.mozilla.com',
  'notify.windows.com',
  'push.apple.com',
];

export interface Subscription {
  endpoint: string;
  keys: { p256dh: string; auth: string };
}

function isPushService(endpoint: string): boolean {
  const { protocol, hostname } = new URL(endpoint);
  return (
    protocol === 'https:' &&
    PUSH_SERVICES.some((host) => hostname === host || hostname.endsWith(`.${host}`))
  );
}

export class PushService {
  constructor(
    private readonly db: Database,
    private readonly keys: Config['push'],
    private readonly log: Logger,
  ) {}

  /** Null when notifications are not set up on this server. */
  get publicKey(): string | null {
    return this.keys?.publicKey ?? null;
  }

  /** Also called on every later visit, which keeps the alerts going. */
  async subscribe({ endpoint, keys }: Subscription): Promise<void> {
    if (!this.keys) throw new AppError(503, 'PUSH_OFF', 'Notifications are not set up here');
    if (!isPushService(endpoint)) throw new AppError(400, 'INVALID_INPUT', 'Unknown push service');
    const activeUntil = new Date(Date.now() + ACTIVE_FOR_MS);
    await this.db
      .insert(pushSubscriptions)
      .values({ endpoint, ...keys, activeUntil })
      .onConflictDoUpdate({
        target: pushSubscriptions.endpoint,
        set: { ...keys, activeUntil },
      });
  }

  async unsubscribe(endpoint: string): Promise<void> {
    await this.db.delete(pushSubscriptions).where(eq(pushSubscriptions.endpoint, endpoint));
  }

  async announceWicket(ball: Ball, innings: InningsState): Promise<void> {
    if (!this.keys || !ball.wicket) return;
    const { player } = ball.wicket;
    const line = innings.batters.find((b) => b.name === player)!;
    await this.sendToAll({
      title: `Wicket! ${surname(player)} out for ${line.runs} (${line.balls})`,
      body: `${line.dismissal}. ${innings.batting.name} ${scoreText(innings)}`,
      // A new alert replaces the last one instead of piling up.
      tag: `${ball.matchId}-wicket`,
      url: '/',
    });
  }

  private async sendToAll(message: object): Promise<void> {
    const now = new Date();
    const subscriptions = await this.db
      .select()
      .from(pushSubscriptions)
      .where(gt(pushSubscriptions.activeUntil, now));
    const payload = JSON.stringify(message);
    for (let i = 0; i < subscriptions.length; i += AT_ONCE) {
      const group = subscriptions.slice(i, i + AT_ONCE);
      await Promise.all(group.map((s) => this.send(s, payload)));
    }
    await this.db
      .delete(pushSubscriptions)
      .where(lt(pushSubscriptions.activeUntil, new Date(now.getTime() - 24 * HOUR)));
  }

  private async send(
    { endpoint, p256dh, auth }: typeof pushSubscriptions.$inferSelect,
    payload: string,
  ): Promise<void> {
    try {
      await webpush.sendNotification({ endpoint, keys: { p256dh, auth } }, payload, {
        TTL: TTL_SECONDS,
        urgency: 'high',
        timeout: 5_000,
        vapidDetails: this.keys!,
      });
    } catch (error) {
      // 404 and 410 mean the browser has thrown the subscription away.
      if (error instanceof WebPushError && [404, 410].includes(error.statusCode)) {
        await this.unsubscribe(endpoint);
      } else {
        this.log.warn({ err: error }, 'Could not send a notification');
      }
    }
  }
}
