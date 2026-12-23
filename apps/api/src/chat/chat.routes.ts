import { chatSchema } from '@krikbuzz/shared';
import { Router } from 'express';
import { z } from 'zod';
import { requireUser } from '../auth/guards';
import { notFound } from '../lib/errors';
import { parse } from '../lib/http';
import type { MatchService } from '../matches/match.service';
import type { ChatService } from './chat.service';

const pageSchema = z.object({ before: z.coerce.number().int().positive().optional() });

export function chatRoutes(matches: MatchService, chat: ChatService): Router {
  const router = Router();

  router.get('/:id/chat', async (req, res) => {
    if (!matches.isLive(req.params.id)) throw notFound('Live match');
    const { before } = parse(pageSchema, req.query);
    res.json({ messages: await chat.history(req.params.id, before) });
  });

  router.post('/:id/chat', async (req, res) => {
    const user = requireUser(req);
    if (!matches.isLive(req.params.id)) throw notFound('Live match');
    const { text } = parse(chatSchema, req.body);
    res.status(201).json({ message: await chat.send(user, matches.match.state, text) });
  });

  return router;
}
