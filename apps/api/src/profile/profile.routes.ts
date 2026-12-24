import { PHOTO_MAX_BYTES, PHOTO_TYPES, profileSchema } from '@krikbuzz/shared';
import express, { Router, type Request } from 'express';
import { z } from 'zod';
import { requireUser } from '../auth/guards';
import { isObviousAbuse } from '../chat/blocklist';
import { AppError, notFound, tooMany } from '../lib/errors';
import { clientIp, parse } from '../lib/http';
import type { RateLimiter } from '../lib/rate-limit';
import type { ProfileService } from './profile.service';

const WINDOW_MS = 10 * 60_000;
const CHANGES_PER_FAN = 30;
/** Generous, because a whole college or office can share one address. */
const PHOTOS_PER_ADDRESS = 200;

const photoSchema = z.object({ userId: z.uuid(), version: z.string().regex(/^[0-9a-f]{12}$/) });

interface Options {
  profiles: ProfileService;
  limiter: RateLimiter;
  /** Names and pictures are part of the leaderboard and the chat. */
  onChange: () => void;
}

export function profileRoutes({ profiles, limiter, onChange }: Options): Router {
  const router = Router();

  async function admit(key: string, limit: number): Promise<void> {
    const verdict = await limiter.hit(key, limit, WINDOW_MS);
    if (!verdict.allowed) throw tooMany('Too many changes. Try again later.', verdict.retryAfterMs);
  }

  router.put('/', async (req, res) => {
    const user = requireUser(req);
    const changes = parse(profileSchema, req.body);
    if (changes.name && isObviousAbuse(changes.name)) {
      const fields = { name: 'Choose a friendlier name' };
      throw new AppError(400, 'INVALID_INPUT', fields.name, { fields });
    }
    await admit(`profile:${user.id}`, CHANGES_PER_FAN);
    const session = await profiles.update(user.id, changes);
    onChange();
    res.json(session);
  });

  /** The body is the photo itself. The browser has already cut it to a small square. */
  const readPhoto = express.raw({ type: [...PHOTO_TYPES], limit: PHOTO_MAX_BYTES });

  router.put('/photo', admitUpload, readPhoto, async (req, res) => {
    if (!Buffer.isBuffer(req.body)) {
      throw new AppError(415, 'NOT_A_PICTURE', 'Choose a photo in JPEG, PNG or WebP format');
    }
    const session = await profiles.setPhoto(requireUser(req).id, req.body);
    onChange();
    res.json(session);
  });

  /** Runs first, so nobody can send us large files without an account. */
  async function admitUpload(req: Request, _res: unknown, next: () => void): Promise<void> {
    const user = requireUser(req);
    await admit(`profile:${user.id}`, CHANGES_PER_FAN);
    await admit(`photo:${clientIp(req)}`, PHOTOS_PER_ADDRESS);
    next();
  }

  return router;
}

export function photoRoutes(profiles: ProfileService): Router {
  const router = Router();

  router.get('/:userId/:version', async (req, res) => {
    const wanted = photoSchema.safeParse(req.params);
    const photo = wanted.success
      ? await profiles.photo(wanted.data.userId, wanted.data.version)
      : null;
    if (!photo) throw notFound('Photo');
    res
      .set({
        'Content-Type': photo.type,
        'Cache-Control': 'public, max-age=31536000, immutable',
        // It is a picture and nothing else, even for somebody who opens it on its own.
        'Content-Security-Policy': "default-src 'none'; sandbox",
      })
      .end(photo.bytes);
  });

  return router;
}
