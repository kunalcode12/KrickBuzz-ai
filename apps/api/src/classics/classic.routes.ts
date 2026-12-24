import type { ClassicMode, Recording } from '@krikbuzz/shared';
import { Router } from 'express';
import { z } from 'zod';
import { CLASSICS, classicById, storyOf, summaryOf } from '.';
import { createGate } from '../lib/async';
import { encode, sendEncoded, type EncodedJson } from '../lib/encoded-json';
import { notFound, tooMany } from '../lib/errors';
import { clientIp, parse } from '../lib/http';
import { LruCache } from '../lib/lru';
import type { RateLimiter } from '../lib/rate-limit';
import { seededRng } from '../simulator/rng';
import { playMatch } from './recording';
import type { Classic } from './scorebook';

/** Generous, because a whole college or office can share one address. */
const PER_ADDRESS = 240;
const WINDOW_MS = 60_000;
/** The files only change with a new version of the server. */
const FOR_AN_HOUR = 'public, max-age=3600';

const recordingSchema = z.object({
  mode: z.enum(['again', 'replay']).default('replay'),
  /** The same seed always gives the same match, so a copy of it can be kept. */
  seed: z.coerce.number().int().min(1).max(999_999).default(1),
});

export function classicRoutes(limiter: RateLimiter): Router {
  const router = Router();
  const recordings = new LruCache<string, Promise<EncodedJson>>(CLASSICS.length + 8);
  /** Nothing else here takes as long, and the next ball must not wait behind a crowd. */
  const oneAtATime = createGate(1);
  const list = encode({ classics: CLASSICS.map(summaryOf) });

  const find = (id: string): Classic => {
    const classic = classicById(id);
    if (!classic) throw notFound('Match');
    return classic;
  };

  router.get('/', async (req, res) => {
    sendEncoded(req, res, await list, FOR_AN_HOUR);
  });

  router.get('/:id/story', (req, res) => {
    res.set('Cache-Control', FOR_AN_HOUR).json({ story: storyOf(find(req.params.id)) });
  });

  const record = (classic: Classic, mode: ClassicMode, seed: number) =>
    oneAtATime(() => {
      const { fixture, balls } = playMatch(classic, mode, seededRng(seed));
      return encode({ fixture, balls, story: storyOf(classic) } satisfies Recording);
    });

  router.get('/:id/recording', async (req, res) => {
    const classic = find(req.params.id);
    const { mode, seed } = parse(recordingSchema, req.query);
    const verdict = await limiter.hit(`recording:${clientIp(req)}`, PER_ADDRESS, WINDOW_MS);
    if (!verdict.allowed) throw tooMany('Too many matches at once', verdict.retryAfterMs);

    const key = mode === 'replay' ? classic.id : `${classic.id}-${seed}`;
    let body = recordings.get(key);
    if (!body) {
      body = record(classic, mode, seed);
      recordings.set(key, body);
      body.catch(() => recordings.delete(key));
    }
    sendEncoded(req, res, await body, FOR_AN_HOUR);
  });

  return router;
}
