'use client';

import { currentInnings, formatOvers, type MatchState } from '@krikbuzz/shared';
import { Eye } from 'lucide-react';
import { ViewTransition, type ReactNode } from 'react';
import { RollingNumber } from '@/components/ui/rolling-number';
import { Skeleton } from '@/components/ui/card';
import { useLive, useMatch } from '@/features/live/store';
import { cn } from '@/lib/cn';
import { Backdrop } from './backdrop';
import { MomentOverlay } from './moment';
import { OverStrip } from './over-strip';
import { panes, situation } from './situation';
import { SavedCopyNote, StatusPill } from './status-pill';

export const SURFACE =
  'relative isolate overflow-hidden rounded-[2rem] bg-team text-ink transition-[background-color] duration-700';

/** The same name on every page, so the browser morphs one scoreboard into the next. */
export const Morph = ({ children }: { children: ReactNode }) => (
  <ViewTransition name="scoreboard" share="morph" default="none">
    {children}
  </ViewTransition>
);

export function Viewers() {
  const viewers = useLive((s) => s.data?.viewers ?? 0);
  const isAlone = useLive((s) => s.kind === 'replay');
  if (isAlone) return null;
  return (
    <span className="figures flex items-center gap-1.5">
      <Eye className="size-4.5" aria-hidden />
      <span className="sr-only">Watching now:</span>
      {Math.max(1, viewers).toLocaleString()}
    </span>
  );
}

interface ScoreProps {
  match: MatchState;
  /** Small digits need more ink to stay readable on the darker team colours. */
  small?: boolean;
  className?: string;
}

export function Score({ match, small = false, className }: ScoreProps) {
  const innings = currentInnings(match);
  return (
    <p className={cn('display flex items-baseline tracking-[-0.02em]', className, 'leading-[0.8]')}>
      <RollingNumber value={innings.runs} />
      <span
        className={cn('flex items-baseline text-[0.58em]', small ? 'opacity-85' : 'opacity-70')}
      >
        <span className="sr-only"> for </span>
        <span aria-hidden>/</span>
        <RollingNumber value={innings.wickets} />
      </span>
    </p>
  );
}

/** The big card on a phone. A wide screen has the hero instead. */
export function Scoreboard({ className }: { className?: string }) {
  const match = useMatch();
  if (!match) return <Skeleton className={cn('h-[18.5rem] rounded-[2rem]', className)} />;
  const innings = currentInnings(match);

  return (
    <Morph>
      <section
        aria-label="Live score"
        data-team={innings.batting.colour}
        className={cn(SURFACE, 'p-4', className)}
      >
        <Backdrop team={innings.batting} />
        <div className="grid min-w-0 gap-3.5">
          <div className="flex items-center justify-between gap-3 font-medium">
            <StatusPill />
            <span className="truncate">{innings.batting.city} batting</span>
            <Viewers />
          </div>
          <div className="flex items-end justify-between gap-3">
            <Score match={match} className="text-[clamp(4.5rem,22.5vw,5.5rem)]" />
            <p className="figures text-right leading-tight font-medium">
              <span className="display block text-[2rem] leading-none">
                {formatOvers(innings.legalBalls)}
              </span>
              overs
            </p>
          </div>
          <p className="display text-[1.35rem] leading-tight">{situation(match)}</p>
          <OverStrip innings={innings} seq={match.lastSeq} />
          <dl className="grid grid-cols-3 gap-2">
            {panes(match).map(({ value, label }) => (
              <div key={label} className="rounded-[1.15rem] bg-white/28 px-3 py-2">
                <dd className="display figures text-[1.4rem] leading-tight">{value}</dd>
                <dt className="truncate text-sm font-medium">{label}</dt>
              </div>
            ))}
          </dl>
          <SavedCopyNote />
        </div>
        <MomentOverlay />
      </section>
    </Morph>
  );
}

/** One line with the score, for pages where the match is not the main thing. */
export function CompactScoreboard({ className }: { className?: string }) {
  const match = useMatch();
  if (!match) return <Skeleton className={cn('h-19 rounded-3xl', className)} />;
  const innings = currentInnings(match);

  return (
    <Morph>
      <section
        aria-label="Live score"
        data-team={innings.batting.colour}
        className={cn(
          SURFACE,
          'flex items-center justify-between gap-4 rounded-3xl px-4 py-3.5',
          className,
        )}
      >
        <div className="flex items-baseline gap-2">
          <Score small match={match} className="text-[2.3rem] leading-none" />
          <span className="display figures text-xl opacity-85">
            {formatOvers(innings.legalBalls)}
          </span>
        </div>
        <p className="hidden truncate font-medium sm:block">{situation(match)}</p>
        <OverStrip
          innings={innings}
          seq={match.lastSeq}
          className="w-46 justify-end gap-1.5 text-sm"
        />
        <MomentOverlay />
      </section>
    </Morph>
  );
}
