import type { ClassicSummary, TeamSummary } from '@krikbuzz/shared';
import type { Route } from 'next';
import Link from 'next/link';
import { Crest } from '@/components/ui/crest';
import { PlayerPhoto } from '@/components/ui/player-photo';
import { Skeleton } from '@/components/ui/card';
import { cn } from '@/lib/cn';
import { playedOn } from './classics';

/** Both sides' colours, meeting in the middle at an angle. */
export function TwoColours({ teams: [first, second] }: { teams: [TeamSummary, TeamSummary] }) {
  return (
    <div aria-hidden className="absolute inset-0 -z-10">
      <span data-team={first.colour} className="absolute inset-0 bg-team" />
      <span className="absolute inset-0 bg-ink [clip-path:polygon(58%_0,100%_0,100%_100%,41%_100%)]" />
      <span
        data-team={second.colour}
        className="absolute inset-0 bg-team [clip-path:polygon(59%_0,100%_0,100%_100%,42%_100%)]"
      />
      <span className="absolute inset-0 mown" />
    </div>
  );
}

/** A real match, as a poster that makes you want to see it. It never tells who won. */
export function Poster({ classic, className }: { classic: ClassicSummary; className?: string }) {
  const { id, title, date, tagline, stars, teams } = classic;
  const [first, second] = teams;
  return (
    <Link
      href={`/classics/${id}` as Route}
      className={cn(
        'group isolate grid grid-rows-[auto_1fr] overflow-hidden rounded-card bg-card shadow-[inset_0_0_0_1px_var(--edge)] transition-transform duration-300 ease-soft hover:-translate-y-1 active:scale-[0.985]',
        className,
      )}
    >
      <div className="relative isolate grid h-40 content-between p-3.5 text-ink">
        <TwoColours teams={teams} />
        <div className="flex items-start justify-between">
          <Crest
            team={first}
            className="size-16 transition-transform duration-500 ease-spring group-hover:-rotate-6 group-hover:scale-110"
          />
          <Crest
            team={second}
            className="size-16 transition-transform duration-500 ease-spring group-hover:scale-110 group-hover:rotate-6"
          />
        </div>
        <div className="flex justify-center">
          {stars.map((name, i) => (
            <PlayerPhoto
              key={name}
              name={name}
              colour={first.colour}
              className={cn(
                'shadow-[0_0_0_3px_#fff]',
                i === 1 ? 'z-1 -mx-2 size-19' : 'mt-3 size-16',
              )}
            />
          ))}
        </div>
      </div>
      <div className="grid content-start gap-1 p-4.5 pt-5">
        <p className="figures text-sm text-muted">{playedOn(date)}</p>
        <h3 className="text-xl">{title}</h3>
        <p className="line-clamp-2 leading-snug text-muted">{tagline}</p>
      </div>
    </Link>
  );
}

export const PosterSkeleton = ({ className }: { className?: string }) => (
  <div aria-hidden className={cn('overflow-hidden rounded-card bg-card', className)}>
    <Skeleton className="h-40 rounded-none" />
    <div className="grid gap-2.5 p-4.5 pt-5">
      <Skeleton className="h-3.5 w-24 rounded-full" />
      <Skeleton className="h-5 w-40 rounded-full" />
      <Skeleton className="h-4 rounded-full" />
    </div>
  </div>
);
