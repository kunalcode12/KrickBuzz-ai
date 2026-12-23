import { loginSchema, signupSchema } from '@krikbuzz/shared';
import { Router } from 'express';
import { AppError, tooMany, unauthorized } from '../lib/errors';
import { clientIp, parse } from '../lib/http';
import type { MemoryRateLimiter } from '../lib/rate-limit';
import type { AuthService } from './auth.service';
import { requireUser } from './guards';

const WINDOW_MS = 10 * 60_000;
// Generous, because a whole college or office can share one address.
const SIGNUPS_PER_ADDRESS = 500;
const FAILED_LOGINS_PER_EMAIL = 10;
const FAILED_LOGINS_PER_ADDRESS = 200;

export function authRoutes(auth: AuthService, limiter: MemoryRateLimiter): Router {
  const router = Router();

  router.post('/signup', async (req, res) => {
    const input = parse(signupSchema, req.body);
    const verdict = await limiter.hit(`signup:${clientIp(req)}`, SIGNUPS_PER_ADDRESS, WINDOW_MS);
    if (!verdict.allowed) throw tooMany('Too many new accounts from here', verdict.retryAfterMs);
    res.status(201).json(await auth.signup(input));
  });

  router.post('/login', async (req, res) => {
    const input = parse(loginSchema, req.body);
    const checks = [
      [`login:${input.email}`, FAILED_LOGINS_PER_EMAIL],
      [`login:${clientIp(req)}`, FAILED_LOGINS_PER_ADDRESS],
    ] as const;
    for (const [key, limit] of checks) {
      const verdict = limiter.peek(key, limit, WINDOW_MS);
      if (!verdict.allowed) throw tooMany('Too many failed attempts', verdict.retryAfterMs);
    }
    try {
      res.json(await auth.login(input));
    } catch (error) {
      if (error instanceof AppError && error.status === 401) {
        for (const [key, limit] of checks) await limiter.hit(key, limit, WINDOW_MS);
      }
      throw error;
    }
  });

  router.get('/me', async (req, res) => {
    const user = await auth.findById(requireUser(req).id);
    if (!user) throw unauthorized('This account no longer exists');
    res.json({ user });
  });

  return router;
}
