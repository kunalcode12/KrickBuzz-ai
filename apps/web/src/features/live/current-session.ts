import type { FanMessage } from '@krikbuzz/shared';
import type { LiveSession } from './live-session';

/* The one live connection of the app, for everything outside of React that has to reach it. */

let session: LiveSession | null = null;

export function setSession(next: LiveSession | null): void {
  session = next;
}

/** Lets any "Try again" button skip the wait. */
export const retryLive = () => session?.retry();

/** False when there is no connection to send it over. */
export const sendLive = (message: FanMessage): boolean => session?.send(message) ?? false;
