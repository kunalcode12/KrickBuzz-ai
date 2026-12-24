export const API_URL = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000').replace(
  /\/+$/,
  '',
);
export const SOCKET_URL = `${API_URL.replace(/^http/, 'ws')}/ws`;

/** The key of the GIF library. Empty when there is none. */
export const KLIPY_KEY = process.env.NEXT_PUBLIC_KLIPY_API_KEY ?? '';

/** The match that never stops. Finished games live on under demo-1, demo-2 and so on. */
export const LIVE_MATCH = 'demo';
export const LIVE_MATCH_URL = `${API_URL}/api/matches/${LIVE_MATCH}`;
