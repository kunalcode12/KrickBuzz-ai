import { pushSubscriptionSchema } from '@krikbuzz/shared';
import { Router } from 'express';
import { z } from 'zod';
import { tooMany } from '../lib/errors';
import { clientIp, parse } from '../lib/http';
import type { RateLimiter } from '../lib/rate-limit';
import type { PushService } from './push.service';

const PER_ADDRESS = 200;
const WINDOW_MS = 10 * 60_000;

export function pushRoutes(push: PushService, limiter: RateLimiter): Router {
  const router = Router();

  router.get('/key', (_req, res) => {
    res.json({ publicKey: push.publicKey });
  });

  router.post('/subscribe', async (req, res) => {
    const verdict = await limiter.hit(`push:${clientIp(req)}`, PER_ADDRESS, WINDOW_MS);
    if (!verdict.allowed) throw tooMany('Too many requests', verdict.retryAfterMs);
    await push.subscribe(parse(pushSubscriptionSchema, req.body));
    res.status(204).end();
  });

  router.post('/unsubscribe', async (req, res) => {
    const { endpoint } = parse(z.object({ endpoint: z.string().max(1000) }), req.body);
    await push.unsubscribe(endpoint);
    res.status(204).end();
  });

  return router;
}
