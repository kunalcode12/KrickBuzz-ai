import { askSchema, type AskEvent } from '@krikbuzz/shared';
import { Router, type Response } from 'express';
import { requireUser } from '../auth/guards';
import { AppError, notFound } from '../lib/errors';
import { parse } from '../lib/http';
import type { Logger } from '../lib/logger';
import type { MatchService } from '../matches/match.service';
import type { AskService } from './ask.service';

/** Sends events as they happen, over a normal HTTP response. */
async function sendEvents(res: Response, events: AsyncIterable<AskEvent>, log: Logger) {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    // no-transform keeps proxies from holding the text back to compress it.
    'Cache-Control': 'no-cache, no-transform',
    'X-Accel-Buffering': 'no',
  });
  const send = (event: AskEvent) => res.write(`data: ${JSON.stringify(event)}\n\n`);
  try {
    for await (const event of events) {
      if (res.destroyed) break;
      send(event);
    }
  } catch (error) {
    // The status line has already gone out, so the error has to travel as an event.
    log.error({ err: error }, 'Answer stream failed');
    const message = error instanceof AppError ? error.message : 'Something went wrong. Try again.';
    send({ type: 'error', message });
  }
  res.end();
}

export function askRoutes(matches: MatchService, ask: AskService, log: Logger): Router {
  const router = Router();

  router.param('id', (_req, _res, next, id: string) => {
    if (!matches.isLive(id)) throw notFound('Live match');
    next();
  });

  router.post('/:id/ask', async (req, res) => {
    const user = requireUser(req);
    const { question } = parse(askSchema, req.body);
    await ask.admit(user.id);
    if (req.accepts(['json', 'text/event-stream']) === 'text/event-stream') {
      await sendEvents(res, ask.stream(user.id, question), log);
    } else {
      res.json(await ask.answer(user.id, question));
    }
  });

  router.get('/:id/ask', async (req, res) => {
    res.json({ messages: await ask.history(requireUser(req).id) });
  });

  router.delete('/:id/ask', async (req, res) => {
    await ask.clear(requireUser(req).id);
    res.status(204).end();
  });

  return router;
}
