import type { MatchSnapshot, MatchSummary } from '@krikbuzz/shared';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';

export const MATCHES_KEY = 'matches';

export function useMatches() {
  return useQuery({
    queryKey: [MATCHES_KEY],
    queryFn: ({ signal }) =>
      api<{ matches: MatchSummary[] }>('/api/matches', { signal }).then((r) => r.matches),
    staleTime: 60_000,
  });
}

/** One finished game with every ball. It never changes again, so it is only fetched once. */
export function useFinishedMatch(id: string) {
  return useQuery({
    queryKey: ['match', id],
    queryFn: ({ signal }) =>
      api<MatchSnapshot>(`/api/matches/${encodeURIComponent(id)}`, { signal }),
    staleTime: Infinity,
  });
}
