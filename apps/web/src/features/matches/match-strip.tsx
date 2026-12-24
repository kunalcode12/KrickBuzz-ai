'use client';

import Link from 'next/link';
import { MatchCard, MatchCardSkeleton } from './match-card';
import { useMatches } from './matches';

/** Other matches as cards to swipe through. */
export function MatchStrip() {
  const { data, error } = useMatches();
  if (error) return null;
  const others = data?.filter((match) => match.status !== 'live').slice(0, 8);
  return (
    <section aria-label="Fixtures and results" className="grid gap-3 pt-2">
      <div className="flex items-baseline justify-between px-1">
        <h2 className="text-xl">Fixtures and results</h2>
        <Link href="/matches" className="text-muted underline-offset-4 hover:underline">
          See all
        </Link>
      </div>
      {/* Upcoming matches are not links, so the strip itself takes the focus and the arrow keys. */}
      <div
        role="group"
        aria-label="Matches, scroll sideways for more"
        tabIndex={0}
        className="no-scrollbar -mx-3.5 flex snap-x snap-mandatory scroll-px-3.5 gap-3 overflow-x-auto px-3.5"
      >
        {others
          ? others.map((match) => (
              <MatchCard
                key={match.id}
                match={match}
                className="w-[82%] max-w-80 shrink-0 snap-start"
              />
            ))
          : [0, 1].map((i) => <MatchCardSkeleton key={i} className="w-[82%] max-w-80 shrink-0" />)}
      </div>
    </section>
  );
}
