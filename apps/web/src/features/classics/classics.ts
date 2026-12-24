import type { ClassicMode, ClassicStory, ClassicSummary, Recording } from '@krikbuzz/shared';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';

/** They only change with a new version of the server. */
const FOR_GOOD = { staleTime: Infinity, gcTime: 30 * 60_000 };

/** Every real match that can be watched. */
export const useClassics = () =>
  useQuery({
    queryKey: ['classics'],
    queryFn: ({ signal }) =>
      api<{ classics: ClassicSummary[] }>('/api/classics', { signal }).then((r) => r.classics),
    ...FOR_GOOD,
  });

/** What really happened in the match that is being played again. */
export const useStory = (id: string | undefined) =>
  useQuery({
    queryKey: ['classics', id, 'story'],
    queryFn: ({ signal }) =>
      api<{ story: ClassicStory }>(`/api/classics/${id}/story`, { signal }).then((r) => r.story),
    enabled: id !== undefined,
    ...FOR_GOOD,
  });

/** `seed` decides how a fresh match goes, so another number is another match. */
export interface Take {
  mode: ClassicMode;
  seed: number;
}

export const AS_IT_WAS: Take = { mode: 'replay', seed: 1 };
export const freshTake = (): Take => ({
  mode: 'again',
  seed: 1 + Math.floor(Math.random() * 999_998),
});

/** A whole match at once. From then on the browser needs no server to play it. */
export const useRecording = (id: string, { mode, seed }: Take) =>
  useQuery({
    queryKey: ['classics', id, mode, seed],
    queryFn: ({ signal }) =>
      api<Recording>(
        `/api/classics/${encodeURIComponent(id)}/recording?mode=${mode}&seed=${seed}`,
        {
          signal,
        },
      ),
    ...FOR_GOOD,
  });

export const playedOn = (date: string) =>
  new Date(`${date}T12:00:00Z`).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });

export const yearOf = (date: string) => date.slice(0, 4);
