import { abortAfter } from '@/lib/abort';
import { ApiError } from '@/lib/api';
import { KLIPY_KEY } from '@/lib/env';

const SEARCH_URL = 'https://api.klipy.com/v2/search';
/** Most fans of this app are in India, so the search is made for there. */
const COUNTRY = 'IN';
const PER_PAGE = 24;
const TIMEOUT_MS = 10_000;

export interface Gif {
  id: string;
  url: string;
  width: number;
  height: number;
  alt: string;
}

interface GifPage {
  gifs: Gif[];
  /** Where the next page starts, or null after the last one. */
  next: string | null;
}

/** What we use of KLIPY's answer. It has the format of Tenor, which closed its API in 2026. */
interface SearchResult {
  results?: {
    id: string;
    title?: string;
    content_description?: string;
    /** Up to 220 pixels wide, which is all a chat needs. */
    media_formats?: { tinygif?: { url: string; dims: [width: number, height: number] } };
  }[];
  next?: string;
}

/** Without a key the chat has stickers, but no GIFs. */
export const hasGifs = KLIPY_KEY !== '';

/**
 * KLIPY wants to be asked by the browser of whoever is searching, and not by a server in between.
 * That is why its key is part of the website. All it can do is search.
 */
export async function searchGifs(
  words: string,
  after: string,
  signal?: AbortSignal,
): Promise<GifPage> {
  const params = new URLSearchParams({
    key: KLIPY_KEY,
    // This is a cricket chat, so "dance" means a cricketer who dances.
    q: /\bcricket\b/i.test(words) ? words : `cricket ${words}`.trim(),
    country: COUNTRY,
    limit: String(PER_PAGE),
    contentfilter: 'high',
    media_filter: 'tinygif',
    ...(after && { pos: after }),
  });
  const limit = abortAfter(TIMEOUT_MS, signal);
  const response = await fetch(`${SEARCH_URL}?${params}`, { signal: limit }).catch(
    (error: unknown) => {
      if (signal?.aborted) throw error;
      return null;
    },
  );
  if (!response?.ok) {
    throw new ApiError(
      response?.status ?? 0,
      'GIFS_UNAVAILABLE',
      'The GIF library did not answer. Try again, or send a sticker.',
    );
  }

  const { results = [], next } = (await response.json()) as SearchResult;
  const gifs = results.flatMap(({ id, title, content_description, media_formats }): Gif[] => {
    if (!media_formats?.tinygif) return [];
    const { url, dims } = media_formats.tinygif;
    const alt = (content_description || title || 'GIF').slice(0, 120);
    return [{ id, url, width: dims[0], height: dims[1], alt }];
  });
  return { gifs, next: (gifs.length > 0 && next) || null };
}
