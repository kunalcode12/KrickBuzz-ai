'use client';

import { scoreLine, type MatchStatus, type MatchSummary } from '@krikbuzz/shared';
import { Button } from '@/components/ui/button';
import { Notice } from '@/components/ui/notice';
import { useMatch } from '@/features/live/store';
import { errorText } from '@/lib/api';
import { MatchCard, MatchCardSkeleton } from './match-card';
import { useMatches } from './matches';

const SECTIONS: { status: MatchStatus; title: string }[] = [
  { status: 'live', title: 'Being played now' },
  { status: 'upcoming', title: 'Coming up' },
  { status: 'finished', title: 'Results' },
];

const GRID = 'grid gap-3.5 sm:grid-cols-2 xl:grid-cols-3';

/** The list is a minute old at worst, but the live score on it should never be behind. */
function LiveMatchCard({ match }: { match: MatchSummary }) {
  const live = useMatch();
  if (live?.fixture.number !== match.fixture) return <MatchCard match={match} />;
  const [first, second] = live.innings;
  return (
    <MatchCard
      match={{ ...match, scores: [scoreLine(first!), second ? scoreLine(second) : null] }}
    />
  );
}

function Section({ title, matches }: { title: string; matches: MatchSummary[] }) {
  if (matches.length === 0) return null;
  return (
    <section className="grid gap-3">
      <h2 className="px-1 text-xl">{title}</h2>
      <div className={GRID}>
        {matches.map((match) =>
          match.status === 'live' ? (
            <LiveMatchCard key={match.id} match={match} />
          ) : (
            <MatchCard key={match.id} match={match} />
          ),
        )}
      </div>
    </section>
  );
}

export function MatchesList() {
  const { data, error, refetch } = useMatches();
  if (!data && error) {
    return (
      <Notice
        mood="hurt"
        title="Matches didn't load"
        action={<Button onClick={() => void refetch()}>Try again</Button>}
      >
        {errorText(error)}
      </Notice>
    );
  }
  if (!data) {
    return (
      <div className={GRID} aria-busy>
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <MatchCardSkeleton key={i} />
        ))}
      </div>
    );
  }
  return (
    <div className="grid gap-7">
      {SECTIONS.map(({ status, title }) => (
        <Section key={status} title={title} matches={data.filter((m) => m.status === status)} />
      ))}
    </div>
  );
}
