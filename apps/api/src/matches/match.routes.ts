import { simulateSchema } from '@krikbuzz/shared';
import { Router } from 'express';
import { z } from 'zod';
import type { AuthService } from '../auth/auth.service';
import { requireAdmin } from '../auth/guards';
import { sendEncoded } from '../lib/encoded-json';
import { notFound } from '../lib/errors';
import { parse } from '../lib/http';
import type { MatchRunner } from '../simulator/runner';
import type { MatchService } from './match.service';

const sinceSchema = z.object({ since: z.coerce.number().int().min(0).default(0) });

export function matchRoutes(matches: MatchService, runner: MatchRunner, auth: AuthService): Router {
  const router = Router();

  router.get('/', async (req, res) => {
    sendEncoded(req, res, await matches.list());
  });

  router.get('/:id', async (req, res) => {
    sendEncoded(req, res, await matches.snapshot(req.params.id));
  });

  router.get('/:id/balls', async (req, res) => {
    const { since } = parse(sinceSchema, req.query);
    res.json({ balls: await matches.ballsSince(req.params.id, since) });
  });

  router.post('/:id/simulate', requireAdmin(auth), async (req, res) => {
    if (!matches.isLive(String(req.params.id))) throw notFound('Live match');
    const { balls, outcome } = parse(simulateSchema, req.body);
    res.json({ balls: await runner.bowlNow(balls, outcome) });
  });

  return router;
}
