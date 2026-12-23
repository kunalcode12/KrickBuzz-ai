import type { PublicUser, Role } from '@krikbuzz/shared';
import { jwtVerify, SignJWT } from 'jose';

const ISSUER = 'krikbuzz';
const LIFETIME = '7d';

export interface TokenUser {
  id: string;
  name: string;
  role: Role;
}

export class Tokens {
  private readonly key: Uint8Array;

  constructor(secret: string) {
    this.key = new TextEncoder().encode(secret);
  }

  sign(user: PublicUser): Promise<string> {
    return new SignJWT({ name: user.name, role: user.role })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject(user.id)
      .setIssuer(ISSUER)
      .setIssuedAt()
      .setExpirationTime(LIFETIME)
      .sign(this.key);
  }

  /** Returns null for anything that is not a valid, unexpired token of ours. */
  async verify(token: string): Promise<TokenUser | null> {
    try {
      const { payload } = await jwtVerify(token, this.key, {
        issuer: ISSUER,
        algorithms: ['HS256'],
      });
      const { sub, name, role } = payload;
      if (typeof sub !== 'string' || typeof name !== 'string') return null;
      return { id: sub, name, role: role === 'admin' ? 'admin' : 'fan' };
    } catch {
      return null;
    }
  }
}
