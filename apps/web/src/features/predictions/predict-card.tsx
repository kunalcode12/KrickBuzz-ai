'use client';

import {
  BUCKETS,
  currentInnings,
  nextOver,
  POINTS_EXACT,
  POINTS_NEXT_TO_IT,
  type Bucket,
  type MatchState,
  type OverRef,
  type PickCounts,
  type Prediction,
} from '@krikbuzz/shared';
import Link from 'next/link';
import { Loader } from '@/components/ui/loader';
import { Skeleton } from '@/components/ui/card';
import { toast } from '@/components/ui/toast';
import { whenSignedIn } from '@/features/auth/prompt';
import { ballsLeftInOver } from '@/features/live/live-data';
import { liveStore, useLive, useMatch } from '@/features/live/store';
import { cn } from '@/lib/cn';
import { bucketLabel, sameOver, standingOf, useMyPredictions, usePredict } from './predictions';

function questionFor(match: MatchState, next: OverRef): string {
  const innings = currentInnings(match);
  if (next.innings !== innings.number)
    return `How many runs in ${innings.bowling.city}'s first over?`;
  return `How many runs in over ${next.over + 1}?`;
}

function lockText(match: MatchState): string {
  const left = ballsLeftInOver(match);
  if (left === 0) return 'Last chance';
  return `${left} ball${left === 1 ? '' : 's'} left`;
}

/** One of the fan's last picks, peeking out from behind the card like a pile of betting slips. */
function Slip({
  prediction,
  match,
  behind,
}: {
  prediction: Prediction;
  match: MatchState;
  behind: boolean;
}) {
  const standing = standingOf(prediction, match);
  const outcome = {
    waiting: 'up next',
    running: `${standing.kind === 'running' ? standing.runs : 0} so far`,
    scored: `+${standing.kind === 'scored' ? standing.points : 0}`,
    void: 'not bowled',
  }[standing.kind];
  return (
    <div
      className={cn(
        'figures flex animate-rise justify-between gap-3 rounded-t-[1.6rem] px-4.5 pt-2.5 pb-8 font-medium',
        behind ? 'mx-5.5 -mb-5.5 bg-mint text-ink' : 'mx-2.5 -mb-5.5 bg-slip text-white',
      )}
    >
      <span className="truncate">
        Over {prediction.over + 1}: you said {bucketLabel(prediction.bucket)}
      </span>
      <span className="shrink-0">{outcome}</span>
    </div>
  );
}

interface PickButtonProps {
  bucket: Bucket;
  state: 'open' | 'mine' | 'other';
  busy: boolean;
  /** Part of all fans who chose this, from 0 to 1. Null until this fan has picked too. */
  share: number | null;
  onPick: () => void;
}

function PickButton({ bucket, state, busy, share, onPick }: PickButtonProps) {
  const percent = share === null ? null : Math.round(share * 100);
  const isMine = state === 'mine';
  return (
    <button
      type="button"
      disabled={state !== 'open' || busy}
      aria-pressed={isMine}
      onClick={onPick}
      className={cn(
        'relative grid content-center overflow-hidden rounded-[1.25rem] px-3 pt-2.5 pb-2 text-left transition-[scale,background-color] duration-300 xl:text-center',
        isMine ? 'bg-ink text-white' : 'bg-white/50 text-ink',
        state === 'open' && 'hover:bg-white/80 active:scale-[0.96]',
      )}
    >
      {percent !== null && (
        <span
          aria-hidden
          className={cn(
            'absolute inset-x-0 bottom-0 transition-[height] duration-700 ease-soft',
            isMine ? 'bg-white/15' : 'bg-white/45',
          )}
          style={{ height: `${percent}%` }}
        />
      )}
      <span className="display figures relative block text-[1.7rem] leading-none xl:text-4xl">
        {bucketLabel(bucket)}
      </span>
      <span className="figures relative block truncate pt-1 text-sm leading-tight font-medium">
        {busy ? (
          <Loader balls={3} label="Saving your pick" className="text-base" />
        ) : isMine ? (
          percent === null ? (
            'Your pick'
          ) : (
            `You + ${percent}%`
          )
        ) : percent === null ? (
          'runs'
        ) : (
          `${percent}% of fans`
        )}
      </span>
    </button>
  );
}

const shareOf = (counts: PickCounts, bucket: Bucket) => {
  const total = BUCKETS.reduce((sum, b) => sum + counts[b], 0);
  return total === 0 ? 0 : counts[bucket] / total;
};

interface PredictCardProps {
  /** Shows the fan's last picks behind the card. */
  slips?: boolean;
  linkToBoard?: boolean;
  className?: string;
}

export function PredictCard({ slips = true, linkToBoard = true, className }: PredictCardProps) {
  const match = useMatch();
  const picks = useLive((s) => s.data?.picks ?? null);
  const { data } = useMyPredictions();
  const predict = usePredict();
  if (!match) return <Skeleton className={cn('h-44 rounded-card', className)} />;

  const next = nextOver(match);
  const mine = (data?.predictions ?? []).filter((p) => p.fixture === match.fixture.number);
  const current = next && mine.find((p) => sameOver(p, next));
  const earlier = mine.filter((p) => p !== current).slice(-2);
  const counts = [picks, data?.next].find((c) => c && next && sameOver(c, next))?.counts;

  const pick = (bucket: Bucket) => {
    whenSignedIn('to predict the next over', () => {
      // Signing in takes a moment, and the over may have started in the meantime.
      const latest = liveStore.getState().data?.match;
      const open = latest && nextOver(latest);
      if (!next || !open || !sameOver(open, next)) {
        toast('That over has started already. The next one is open.');
        return;
      }
      predict.mutate({ ...next, bucket });
    });
  };

  return (
    <div className={cn('grid', className)}>
      {slips &&
        earlier.map((prediction, i) => (
          <Slip
            key={prediction.id}
            prediction={prediction}
            match={match}
            behind={earlier.length === 2 && i === 0}
          />
        ))}
      <section
        aria-label="Predict the next over"
        className="relative grid grid-rows-[auto_1fr_auto] gap-3.5 rounded-card bg-butter p-4.5 text-ink"
      >
        {next ? (
          <>
            <div className="flex items-start justify-between gap-3">
              <h2 className="text-[1.6rem] leading-[1.05]">{questionFor(match, next)}</h2>
              <span className="figures shrink-0 rounded-full bg-ink px-3 py-1.5 text-sm font-medium text-white">
                {lockText(match)}
              </span>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {BUCKETS.map((bucket) => (
                <PickButton
                  key={bucket}
                  bucket={bucket}
                  state={!current ? 'open' : current.bucket === bucket ? 'mine' : 'other'}
                  busy={predict.isPending && predict.variables.bucket === bucket}
                  share={current && counts ? shareOf(counts, bucket) : null}
                  onPick={() => pick(bucket)}
                />
              ))}
            </div>
            <p className="flex justify-between gap-3 text-sm font-medium">
              <span>
                Right: {POINTS_EXACT} points. One off: {POINTS_NEXT_TO_IT}.
              </span>
              {linkToBoard && (
                <Link href="/fans" className="underline-offset-4 hover:underline">
                  Leaderboard
                </Link>
              )}
            </p>
          </>
        ) : (
          <>
            <h2 className="text-[1.6rem]">No overs left to predict</h2>
            <p className="font-medium">
              This is the last one. The next match starts seconds after it ends.
            </p>
          </>
        )}
      </section>
    </div>
  );
}
