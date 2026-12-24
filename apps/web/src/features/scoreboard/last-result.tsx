'use client';

import { ArrowRight, X } from 'lucide-react';
import type { Route } from 'next';
import Link from 'next/link';
import { useState } from 'react';
import { useLive } from '@/features/live/store';

/** Long enough for everyone to read it, which is about half a minute. */
const OVERS_ON_SCREEN = 2;

/** The next match starts seconds after the last one, so its result stays up for two more overs. */
export function LastResult() {
  const finished = useLive((s) => s.data?.finished ?? null);
  const match = useLive((s) => s.data?.match ?? null);
  const [dismissed, setDismissed] = useState(0);
  if (!finished || !match) return null;

  const { fixture, result } = finished.state;
  const isFresh =
    match.fixture.number === fixture.number + 1 &&
    match.innings.length === 1 &&
    match.innings[0]!.legalBalls < OVERS_ON_SCREEN * 6;
  if (!isFresh || !result || dismissed === fixture.number) return null;

  const winner = fixture.teams.find((team) => team.code === result.winner);
  // Until the AI has written a better one, the headline is the result itself.
  const headline = finished.summaries.find((s) => s.innings === 2)?.headline;
  const teaser = headline === result.text ? null : headline;
  return (
    <aside
      data-team={winner?.colour}
      aria-label="Last match"
      className="grid animate-open overflow-hidden"
    >
      <div className="min-h-0">
        <div className="mx-3 -mb-7 flex items-start justify-between gap-3 rounded-t-[1.6rem] bg-team px-4.5 pt-3 pb-10 text-ink">
          <div className="min-w-0">
            <p className="display truncate text-lg">{result.text}</p>
            <Link
              href={`/matches/${fixture.matchId}-${fixture.number}` as Route}
              className="inline-flex items-center gap-1.5 text-sm font-medium underline-offset-4 hover:underline"
            >
              {teaser ?? 'See the full scorecard'}
              <ArrowRight className="size-4 shrink-0" aria-hidden />
            </Link>
          </div>
          <button
            type="button"
            aria-label="Hide the last result"
            onClick={() => setDismissed(fixture.number)}
            className="-mr-1.5 grid size-9 shrink-0 place-items-center rounded-full hover:bg-ink/10"
          >
            <X className="size-4.5" />
          </button>
        </div>
      </div>
    </aside>
  );
}
