import type { LeaderboardResponse, LeaderboardScope } from '@krikbuzz/shared';
import { useQuery } from '@tanstack/react-query';
import { useUser } from '@/features/auth/session';
import { useLive } from '@/features/live/store';
import { api } from '@/lib/api';
import { LIVE_MATCH } from '@/lib/env';

export const LEADERBOARD_KEY = 'leaderboard';

/** The first page comes from the API. After that, new standings arrive over the socket. */
export function useLeaderboard(scope: LeaderboardScope) {
  const user = useUser();
  const pushed = useLive((s) => s.data?.boards[scope]);
  const query = useQuery({
    queryKey: [LEADERBOARD_KEY, scope, user?.id],
    queryFn: ({ signal }) =>
      api<LeaderboardResponse>(`/api/matches/${LIVE_MATCH}/leaderboard?scope=${scope}`, { signal }),
    staleTime: 30_000,
  });

  const rows = pushed ?? query.data?.leaderboard;
  const me = rows?.find((row) => row.userId === user?.id) ?? query.data?.me ?? null;
  return { rows, me, error: query.error, refetch: query.refetch };
}
