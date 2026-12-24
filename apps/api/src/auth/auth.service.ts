import type { AuthResponse, PublicUser, Role } from '@krikbuzz/shared';
import { eq } from 'drizzle-orm';
import type { Database } from '../db/client';
import { users } from '../db/schema';
import { AppError, conflict, pgErrorCode, PG_UNIQUE_VIOLATION } from '../lib/errors';
import type { Logger } from '../lib/logger';
import { publicPicture } from '../profile/picture';
import { checkPassword, hashPassword } from './passwords';
import type { Tokens } from './tokens';

type UserRow = typeof users.$inferSelect;

function toPublic(row: UserRow): PublicUser {
  const picture = publicPicture(row.id, row.picture);
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role,
    ...(picture && { picture }),
  };
}

export class AuthService {
  constructor(
    private readonly db: Database,
    private readonly tokens: Tokens,
  ) {}

  /** Everyone who signs up is a fan. Admins come from the server's own configuration. */
  async signup(input: { name: string; email: string; password: string }): Promise<AuthResponse> {
    const passwordHash = await hashPassword(input.password);
    try {
      const [row] = await this.db
        .insert(users)
        .values({ name: input.name, email: input.email, passwordHash })
        .returning();
      return this.respond(row!);
    } catch (error) {
      if (pgErrorCode(error) === PG_UNIQUE_VIOLATION) {
        throw conflict('EMAIL_TAKEN', 'An account with this email already exists');
      }
      throw error;
    }
  }

  async login(input: { email: string; password: string }): Promise<AuthResponse> {
    const [row] = await this.db.select().from(users).where(eq(users.email, input.email)).limit(1);
    const ok = await checkPassword(input.password, row?.passwordHash ?? null);
    if (!row || !ok) {
      throw new AppError(401, 'BAD_CREDENTIALS', 'Email or password is incorrect');
    }
    return this.respond(row);
  }

  async findById(id: string): Promise<PublicUser | null> {
    const row = await this.rowOf(id);
    return row ? toPublic(row) : null;
  }

  /** A fresh login for somebody who has just changed their profile. */
  async sessionOf(id: string): Promise<AuthResponse | null> {
    const row = await this.rowOf(id);
    return row ? this.respond(row) : null;
  }

  private async rowOf(id: string): Promise<UserRow | undefined> {
    const [row] = await this.db.select().from(users).where(eq(users.id, id)).limit(1);
    return row;
  }

  /** Read from the database, not the token, so taking the admin role away works immediately. */
  async roleOf(id: string): Promise<Role | null> {
    const [row] = await this.db
      .select({ role: users.role })
      .from(users)
      .where(eq(users.id, id))
      .limit(1);
    return row?.role ?? null;
  }

  /** Creates the admin from the environment, or brings an existing account in line with it. */
  async ensureAdmin(admin: { email: string; password: string }, log: Logger): Promise<void> {
    const [existing] = await this.db
      .select()
      .from(users)
      .where(eq(users.email, admin.email))
      .limit(1);
    const upToDate =
      existing?.role === 'admin' && (await checkPassword(admin.password, existing.passwordHash));
    if (upToDate) return;

    const passwordHash = await hashPassword(admin.password);
    await this.db
      .insert(users)
      .values({ email: admin.email, name: 'Match admin', passwordHash, role: 'admin' })
      .onConflictDoUpdate({ target: users.email, set: { passwordHash, role: 'admin' } });
    log.info('Admin account is ready');
  }

  private async respond(row: UserRow): Promise<AuthResponse> {
    const user = toPublic(row);
    return { token: await this.tokens.sign(user), user };
  }
}
