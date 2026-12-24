import compression from 'compression';
import cors from 'cors';
import express, { type Express } from 'express';
import helmet from 'helmet';
import { askRoutes } from './ask/ask.routes';
import { authRoutes } from './auth/auth.routes';
import { authenticate, requireAdmin } from './auth/guards';
import { chatRoutes } from './chat/chat.routes';
import { classicRoutes } from './classics/classic.routes';
import type { Container } from './container';
import { notFound } from './lib/errors';
import { errorHandler, requestLog } from './lib/http';
import { matchRoutes } from './matches/match.routes';
import { predictionRoutes } from './predictions/prediction.routes';
import { photoRoutes, profileRoutes } from './profile/profile.routes';
import { pushRoutes } from './push/push.routes';

export function createApp(c: Container): Express {
  const app = express();
  app.set('trust proxy', 1);

  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
  app.use(
    cors({
      // Sign-in uses a bearer token and no cookies, so allowing any origin gives nothing away.
      origin: c.config.webOrigins.length > 0 ? c.config.webOrigins : '*',
      exposedHeaders: ['Retry-After'],
      maxAge: 86_400,
    }),
  );

  // First, so a health check stays cheap and never depends on anything else.
  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  app.use(requestLog(c.log));
  app.use(compression());
  app.use(express.json({ limit: '10kb' }));
  app.use(authenticate(c.tokens));

  app.use('/api/auth', authRoutes(c.auth, c.limiter));
  app.use('/api/matches', matchRoutes(c.matches, c.runner, c.auth));
  app.use('/api/matches', predictionRoutes(c.matches, c.predictions, c.leaderboard));
  app.use('/api/matches', chatRoutes(c.matches, c.chat));
  app.use('/api/matches', askRoutes(c.matches, c.ask, c.log));
  app.use('/api/classics', classicRoutes(c.limiter));
  app.use('/api/photos', photoRoutes(c.profiles));
  app.use(
    '/api/profile',
    profileRoutes({
      profiles: c.profiles,
      limiter: c.limiter,
      onChange: () => {
        c.leaderboard.forget();
        c.chat.forget();
      },
    }),
  );
  app.use('/api/push', pushRoutes(c.push, c.limiter));
  app.get('/api/admin/status', requireAdmin(c.auth), (_req, res) => {
    res.json(c.status());
  });

  app.use(() => {
    throw notFound('Page');
  });
  app.use(errorHandler(c.log));
  return app;
}
