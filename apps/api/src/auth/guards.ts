import type { Request, RequestHandler } from 'express';
import { forbidden, unauthorized } from '../lib/errors';
import type { AuthService } from './auth.service';
import type { Tokens, TokenUser } from './tokens';

declare module 'express-serve-static-core' {
  interface Request {
    user?: TokenUser;
  }
}

/** Reads the bearer token if there is one. Routes decide for themselves whether they need a user. */
export function authenticate(tokens: Tokens): RequestHandler {
  return async (req, _res, next) => {
    const [scheme, token] = req.get('authorization')?.split(' ') ?? [];
    if (scheme?.toLowerCase() === 'bearer' && token) {
      req.user = (await tokens.verify(token)) ?? undefined;
    }
    next();
  };
}

export function requireUser(req: Request): TokenUser {
  if (!req.user) throw unauthorized();
  return req.user;
}

export function requireAdmin(auth: AuthService): RequestHandler {
  return async (req, _res, next) => {
    const user = requireUser(req);
    if ((await auth.roleOf(user.id)) !== 'admin') throw forbidden();
    next();
  };
}
