import { abortAfter } from '@/lib/abort';
import { ApiError } from '@/lib/api';
import { LIVE_MATCH_URL } from '@/lib/env';
import type { LiveSnapshot } from './live-data';

const TIMEOUT_MS = 75_000;

export interface LoadedMatch {
  snapshot: LiveSnapshot;
  /** When the copy was saved, if the service worker answered from this device. */
  savedAt: string | null;
}

/**
 * Loads the live match. The layout preloads this exact address, and the browser only reuses that
 * early request when ours is just as plain, so no token or other header may be added here.
 */
export async function loadMatch(signal: AbortSignal): Promise<LoadedMatch> {
  const response = await fetch(LIVE_MATCH_URL, {
    signal: abortAfter(TIMEOUT_MS, signal),
  });
  if (!response.ok) throw new ApiError(response.status, 'UNAVAILABLE', 'The match is unavailable.');
  return {
    snapshot: (await response.json()) as LiveSnapshot,
    savedAt: response.headers.get('x-saved-at'),
  };
}
