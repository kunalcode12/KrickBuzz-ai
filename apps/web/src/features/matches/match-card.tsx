import type { MatchSummary } from '@krikbuzz/shared';
import type { Route } from 'next';
import Link from 'next/link';
import { Crest } from '@/components/ui/crest';
import { Skeleton } from '@/components/ui/card';
import { cn } from '@/lib/cn';

const startTime = (iso: string) =>
  new Date(iso).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' });

function Label({ match }: { match: MatchSummary }) {
  if (match.status === 'live') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-coral px-2.5 py-0.5 font-medium text-ink">
        <span aria-hidden className="size-1.5 animate-live rounded-full bg-ink" /> Live
      </span>
    );
  }
  if (match.status === 'upcoming') return <span>Coming up</span>;
  return <span>{match.startedAt && startTime(match.startedAt)}</span>;
}

/** One match with both teams. Upcoming ones have nothing to open yet, so they are not links. */
export function MatchCard({ match, className }: { match: MatchSummary; className?: string }) {
  const content = (
    <>
      <p className="figures flex items-center justify-between gap-3 text-sm whitespace-nowrap text-muted">
        <Label match={match} />
        <span className="truncate">{match.venue}</span>
      </p>
      <ul className="grid gap-2">
        {match.teams.map((team, i) => {
          const score = match.scores[i];
          return (
            <li key={team.code} className="grid grid-cols-[auto_1fr_auto] items-center gap-3">
              <Crest team={team} className="size-10" />
              <span className="truncate font-medium">{team.name}</span>
              {score && (
                <span className="figures text-right">
                  <span className="display text-xl">
                    {score.runs}/{score.wickets}
                  </span>
                  <span className="ml-1.5 text-sm text-muted">{score.overs}</span>
                </span>
              )}
            </li>
          );
        })}
      </ul>
      {match.result && <p className="truncate font-medium">{match.result}</p>}
    </>
  );

  const look = cn(
    'grid content-start gap-3 rounded-card bg-card p-4.5 shadow-[inset_0_0_0_1px_var(--edge)] *:min-w-0',
    className,
  );
  if (match.status === 'upcoming') {
    return <div className={cn(look, 'bg-card/50 shadow-none')}>{content}</div>;
  }
  const href = match.status === 'live' ? '/' : (`/matches/${match.id}` as Route);
  return (
    <Link href={href} className={cn(look, 'transition-transform active:scale-[0.985]')}>
      {content}
    </Link>
  );
}

export const MatchCardSkeleton = ({ className }: { className?: string }) => (
  <div className={cn('grid gap-3 rounded-card bg-card p-4.5', className)} aria-hidden>
    <Skeleton className="h-4 w-24 rounded-full" />
    <Skeleton className="h-10 rounded-full" />
    <Skeleton className="h-10 rounded-full" />
    <Skeleton className="h-4 w-40 rounded-full" />
  </div>
);
