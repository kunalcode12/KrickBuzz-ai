'use client';

import { Skeleton } from '@/components/ui/card';
import { useLive } from '@/features/live/store';
import { LiveUnavailable } from '@/features/match-centre/live-unavailable';
import { CompactScoreboard } from '@/features/scoreboard/scoreboard';
import { SavedCopyNote } from '@/features/scoreboard/status-pill';
import { Scorecard } from './scorecard';

export function LiveScorecard() {
  const phase = useLive((s) => s.phase);
  const data = useLive((s) => s.data);
  if (phase === 'failed') return <LiveUnavailable />;
  return (
    <div className="grid gap-3.5">
      <CompactScoreboard className="lg:hidden" />
      <SavedCopyNote />
      {data ? (
        <Scorecard match={data.match} balls={data.balls} summaries={data.summaries} />
      ) : (
        <div className="grid gap-3.5 lg:grid-cols-2" aria-busy>
          <Skeleton className="h-96 rounded-card" />
          <Skeleton className="hidden h-96 rounded-card lg:block" />
          <Skeleton className="h-64 rounded-card" />
        </div>
      )}
    </div>
  );
}
