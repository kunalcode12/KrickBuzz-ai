import {
  hasStarted,
  pointsFor,
  type Bucket,
  type LiveMessage,
  type MatchState,
  type MyPredictions,
  type OverRef,
  type Prediction,
} from '@krikbuzz/shared';
import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { toast } from '@/components/ui/toast';
import { useSession, useUser } from '@/features/auth/session';
import { api, ApiError, errorText } from '@/lib/api';
import { LIVE_MATCH } from '@/lib/env';

export const PREDICTIONS_KEY = 'predictions';
const PATH = `/api/matches/${LIVE_MATCH}/predictions`;

const keyFor = (userId: string | undefined) => [PREDICTIONS_KEY, userId] as const;

export const sameOver = (a: OverRef, b: OverRef) => a.innings === b.innings && a.over === b.over;

/** "6-10" with a proper dash, as shown on screen. */
export const bucketLabel = (bucket: Bucket) => bucket.replace('-', '–');

export function useMyPredictions() {
  const user = useUser();
  return useQuery({
    queryKey: keyFor(user?.id),
    queryFn: ({ signal }) => api<MyPredictions>(`${PATH}/me`, { signal }),
    enabled: user !== null,
    // Results come in over the socket, so there is no reason to ask again on a timer.
    staleTime: Infinity,
  });
}

function addPrediction(queryClient: QueryClient, prediction: Prediction): void {
  const key = keyFor(useSession.getState().user?.id);
  queryClient.setQueryData<MyPredictions>(key, (old) => ({
    next: old?.next ?? null,
    predictions: [...(old?.predictions ?? []).filter((p) => p.id !== prediction.id), prediction],
  }));
}

export function usePredict() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (pick: OverRef & { bucket: Bucket }) =>
      api<{ prediction: Prediction }>(PATH, { method: 'POST', body: pick }),
    onSuccess: ({ prediction }) => addPrediction(queryClient, prediction),
    onError: (error) => {
      toast(errorText(error), 'bad');
      // Someone picked on another device. Fetch that pick so the card can show it.
      if (error instanceof ApiError && error.code === 'ALREADY_PREDICTED') {
        void queryClient.invalidateQueries({ queryKey: [PREDICTIONS_KEY] });
      }
    },
  });
}

/** Scores the fan's own pick as soon as the over ends. The server has saved the same result. */
export function settleOver(
  queryClient: QueryClient,
  settled: Extract<LiveMessage, { type: 'over' }>,
): Prediction | null {
  const key = keyFor(useSession.getState().user?.id);
  const mine = queryClient
    .getQueryData<MyPredictions>(key)
    ?.predictions.find((p) => p.fixture === settled.fixture && sameOver(p, settled));
  if (!mine || mine.status !== 'open') return null;

  const points = pointsFor(mine.bucket, settled.bucket);
  const scored: Prediction = { ...mine, status: 'scored', points };
  queryClient.setQueryData<MyPredictions>(key, (old) => ({
    next: old?.next ?? null,
    predictions: (old?.predictions ?? []).map((p) => (p.id === scored.id ? scored : p)),
  }));
  return scored;
}

export type Standing =
  | { kind: 'waiting' }
  | { kind: 'running'; runs: number }
  | { kind: 'scored'; points: number; runs: number | null }
  /** The innings ended before this over was bowled, so nobody gets points for it. */
  | { kind: 'void' };

/** Where a prediction stands right now, worked out from the live match. */
export function standingOf(prediction: Prediction, match: MatchState): Standing {
  const innings = match.innings[prediction.innings - 1];
  const over = innings?.overs.find((o) => o.over === prediction.over);
  if (prediction.status === 'void') return { kind: 'void' };
  if (prediction.status === 'scored') {
    return { kind: 'scored', points: prediction.points ?? 0, runs: over?.runs ?? null };
  }
  if (over) return { kind: 'running', runs: over.runs };
  return hasStarted(match, prediction) ? { kind: 'void' } : { kind: 'waiting' };
}
