import { createHash } from 'node:crypto';
import type { AuthResponse, AvatarName } from '@krikbuzz/shared';
import { and, eq } from 'drizzle-orm';
import type { AuthService } from '../auth/auth.service';
import type { Database } from '../db/client';
import { userPhotos, users } from '../db/schema';
import { AppError, unauthorized } from '../lib/errors';
import { LruCache } from '../lib/lru';
import { imageTypeOf, photoRef } from './picture';

export interface Photo {
  type: string;
  bytes: Buffer;
}

interface Changes {
  name?: string;
  /** Null takes the picture away. */
  picture?: string | null;
}

export class ProfileService {
  /** A chat full of fans asks for the same few photos over and over. */
  private readonly photos = new LruCache<string, Promise<Photo | null>>(150);

  constructor(
    private readonly db: Database,
    private readonly auth: AuthService,
  ) {}

  async update(
    userId: string,
    { name, avatar }: { name?: string; avatar?: AvatarName | null },
  ): Promise<AuthResponse> {
    const picture = avatar === undefined ? undefined : avatar && `avatar:${avatar}`;
    if (avatar !== undefined) await this.forgetPhoto(userId);
    return this.save(userId, { name, picture });
  }

  async setPhoto(userId: string, bytes: Buffer): Promise<AuthResponse> {
    const type = imageTypeOf(bytes);
    if (!type) {
      throw new AppError(415, 'NOT_A_PICTURE', 'Choose a photo in JPEG, PNG or WebP format');
    }
    const version = createHash('sha256').update(bytes).digest('hex').slice(0, 12);
    const photo = { version, type, bytes };
    await this.db
      .insert(userPhotos)
      .values({ userId, ...photo })
      .onConflictDoUpdate({ target: userPhotos.userId, set: photo });
    return this.save(userId, { picture: photoRef(version) });
  }

  photo(userId: string, version: string): Promise<Photo | null> {
    const key = `${userId}/${version}`;
    let photo = this.photos.get(key);
    if (!photo) {
      photo = this.load(userId, version);
      this.photos.set(key, photo);
      photo.then(
        (found) => found ?? this.photos.delete(key),
        () => this.photos.delete(key),
      );
    }
    return photo;
  }

  private async load(userId: string, version: string): Promise<Photo | null> {
    const [row] = await this.db
      .select({ type: userPhotos.type, bytes: userPhotos.bytes })
      .from(userPhotos)
      .where(and(eq(userPhotos.userId, userId), eq(userPhotos.version, version)));
    return row ?? null;
  }

  private async forgetPhoto(userId: string): Promise<void> {
    await this.db.delete(userPhotos).where(eq(userPhotos.userId, userId));
  }

  /** The name is part of the login token, so a change of name comes with a new token. */
  private async save(userId: string, changes: Changes): Promise<AuthResponse> {
    const isEmpty = Object.values(changes).every((value) => value === undefined);
    if (!isEmpty) await this.db.update(users).set(changes).where(eq(users.id, userId));
    const session = await this.auth.sessionOf(userId);
    if (!session) throw unauthorized('This account no longer exists');
    return session;
  }
}
