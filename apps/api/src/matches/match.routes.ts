import { simulateSchema } from '@krikbuzz/shared';
import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import type { AuthService } from '../auth/auth.service';
import { requireAdmin } from '../auth/guards';
import { notFound } from '../lib/errors';
import { parse } from '../lib/http';
import type { MatchRunner } from '../simulator/runner';
import type { EncodedJson, MatchService } from './match.service';

const sinceSchema = z.object({ since: z.coerce.number().int().min(0).default(0) });

function sendEncoded(req: Request, res: Response, body: EncodedJson): void {
  res.set({
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-cache',
    Vary: 'Accept-Encoding',
    ETag: body.etag,
  });
  if (req.fresh) {
    res.status(304).end();
  } else if (req.acceptsEncodings('gzip')) {
    res.set('Content-Encoding', 'gzip').end(body.gzipped);
  } else {
    res.end(body.plain);
  }
}

export function matchRoutes(matches: MatchService, runner: MatchRunner, auth: AuthService): Router {
  const router = Router();

  router.get('/', async (_req, res) => {
    res.json({ matches: await matches.list() });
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
