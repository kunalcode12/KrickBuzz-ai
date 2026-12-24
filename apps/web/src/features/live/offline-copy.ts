import { LIVE_MATCH_URL } from '@/lib/env';
import type { LiveData, LiveSnapshot } from './live-data';

/** The cache the service worker looks in when the API can't be reached (see public/sw.js). */
const CACHE = 'matches';

/**
 * Saves the match as it is right now under the address it is normally loaded from. Balls arrive over
 * the socket, which a service worker never sees, so the page has to do this itself.
 */
export async function saveOfflineCopy(data: LiveData): Promise<void> {
  if (!('caches' in window)) return;
  const { match, balls, summaries, reactions, cheers } = data;
  const snapshot: LiveSnapshot = { state: match, balls, summaries, viewers: 0, reactions, cheers };
  const cache = await caches.open(CACHE);
  await cache.put(
    LIVE_MATCH_URL,
    new Response(JSON.stringify(snapshot), {
      headers: { 'Content-Type': 'application/json', 'x-saved-at': new Date().toISOString() },
    }),
  );
}
