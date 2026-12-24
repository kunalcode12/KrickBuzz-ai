const PHOTO = 'photo:';

export const photoRef = (version: string) => `${PHOTO}${version}`;

/**
 * What a browser gets: the name of a drawn picture, or the path of a photo. A new photo gets a new
 * path, so browsers can keep the old one for ever.
 */
export function publicPicture(userId: string, stored: string | null): string | undefined {
  if (!stored?.startsWith(PHOTO)) return stored ?? undefined;
  return `/api/photos/${userId}/${stored.slice(PHOTO.length)}`;
}

/** Looks at the bytes, because the type a browser sends along is only a claim. */
export function imageTypeOf(bytes: Buffer): 'image/webp' | 'image/jpeg' | 'image/png' | null {
  const starts = (hex: string) => bytes.subarray(0, hex.length / 2).toString('hex') === hex;
  if (starts('ffd8ff')) return 'image/jpeg';
  if (starts('89504e470d0a1a0a')) return 'image/png';
  const isWebp = starts('52494646') && bytes.subarray(8, 12).toString('latin1') === 'WEBP';
  return isWebp ? 'image/webp' : null;
}
