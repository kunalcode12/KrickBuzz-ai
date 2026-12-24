import { chatSchema, reactionSchema } from '@krikbuzz/shared';
import { Router, type Request } from 'express';
import { z } from 'zod';
import { requireUser } from '../auth/guards';
import { notFound } from '../lib/errors';
import { parse } from '../lib/http';
import type { MatchService } from '../matches/match.service';
import type { ChatService } from './chat.service';

const id = z.coerce.number().int().positive();
const pageSchema = z.object({ before: id.optional() });

export function chatRoutes(matches: MatchService, chat: ChatService): Router {
  const router = Router();

  router.param('id', (_req, _res, next, matchId: string) => {
    if (!matches.isLive(matchId)) throw notFound('Live match');
    next();
  });

  const messageIn = (req: Request) => {
    const messageId = id.safeParse(req.params.messageId);
    if (!messageId.success) throw notFound('Message');
    return messageId.data;
  };

  router.get('/:id/chat', async (req, res) => {
    const { before } = parse(pageSchema, req.query);
    res.json({ messages: await chat.history(before, req.user?.id) });
  });

  router.post('/:id/chat', async (req, res) => {
    const user = requireUser(req);
    res.status(201).json({ message: await chat.send(user, parse(chatSchema, req.body)) });
  });

  router.put('/:id/chat/:messageId/reaction', async (req, res) => {
    const user = requireUser(req);
    const { emoji } = parse(reactionSchema, req.body);
    res.json({ reactions: await chat.react(user, messageIn(req), emoji) });
  });

  router.delete('/:id/chat/:messageId', async (req, res) => {
    await chat.remove(requireUser(req), messageIn(req));
    res.status(204).end();
  });

  return router;
}
