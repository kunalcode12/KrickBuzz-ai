import { nextOver, predictionSchema, type MyPredictions } from '@krikbuzz/shared';
import { Router } from 'express';
import { z } from 'zod';
import { requireUser } from '../auth/guards';
import { notFound } from '../lib/errors';
import { parse } from '../lib/http';
import type { MatchService } from '../matches/match.service';
import type { LeaderboardService } from './leaderboard.service';
import type { PredictionService } from './prediction.service';

const scopeSchema = z.object({ scope: z.enum(['match', 'all']).default('all') });

export function predictionRoutes(
  matches: MatchService,
  predictions: PredictionService,
  leaderboard: LeaderboardService,
): Router {
  const router = Router();

  router.post('/:id/predictions', async (req, res) => {
    const user = requireUser(req);
    if (!matches.isLive(req.params.id)) throw notFound('Live match');
    const pick = parse(predictionSchema, req.body);
    res.status(201).json({ prediction: await predictions.place(req.params.id, user.id, pick) });
  });

  router.get('/:id/predictions/me', async (req, res) => {
    const user = requireUser(req);
    if (!matches.isLive(req.params.id)) throw notFound('Live match');
    const { id, state } = matches.match;
    const fixture = state.fixture.number;
    const upcoming = nextOver(state);
    const [mine, next] = await Promise.all([
      predictions.mine(id, user.id, fixture),
      upcoming &&
        predictions.picks(id, fixture, upcoming).then((counts) => ({ ...upcoming, counts })),
    ]);
    res.json({ predictions: mine, next } satisfies MyPredictions);
  });

  router.get('/:id/leaderboard', async (req, res) => {
    if (!matches.isLive(req.params.id)) throw notFound('Live match');
    const { scope } = parse(scopeSchema, req.query);
    const { id, state } = matches.match;
    res.json(await leaderboard.get(id, scope, state.fixture.number, req.user?.id));
  });

  return router;
}
