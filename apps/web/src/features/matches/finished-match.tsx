'use client';

import Link from 'next/link';
import { Button, buttonClass } from '@/components/ui/button';
import { Card, CardHead, Skeleton } from '@/components/ui/card';
import { Crest } from '@/components/ui/crest';
import { Notice } from '@/components/ui/notice';
import { Commentary } from '@/features/commentary/commentary';
import { RunRace } from '@/features/scoreboard/run-race';
import { Scorecard } from '@/features/scorecard/scorecard';
import { ApiError, errorText } from '@/lib/api';
import { useFinishedMatch } from './matches';

/** Everything about a game that is over: the result, both innings, the run race and every ball. */
export function FinishedMatch({ id }: { id: string }) {
  const { data, error, refetch } = useFinishedMatch(id);

  if (!data && error) {
    const isGone = error instanceof ApiError && error.status === 404;
    return isGone ? (
      <Notice
        mood="lost"
        title="This match isn't here"
        action={
          <Link href="/matches" className={buttonClass()}>
            See all matches
          </Link>
        }
      >
        It may not have been played yet, or it was so long ago that it has been cleared away.
      </Notice>
    ) : (
      <Notice
        mood="hurt"
        title="The match didn't load"
        action={<Button onClick={() => void refetch()}>Try again</Button>}
      >
        {errorText(error)}
      </Notice>
    );
  }
  if (!data) {
    return (
      <div className="grid gap-3.5" aria-busy>
        <Skeleton className="h-44 rounded-[2rem]" />
        <Skeleton className="h-80 rounded-card" />
        <Skeleton className="h-80 rounded-card" />
      </div>
    );
  }

  const { match, state, balls, summaries, reactions } = data;
  const winner = match.teams.find((team) => team.code === state.result?.winner);
  return (
    <div className="grid gap-3.5 *:min-w-0">
      <section
        data-team={winner?.colour}
        className="grid gap-4 rounded-[2rem] bg-team p-5 text-ink lg:p-7"
      >
        <p className="flex justify-between gap-4 font-medium">
          <span>{match.venue}</span>
          <span className="figures">Match {match.fixture}</span>
        </p>
        <h2 className="text-3xl lg:text-5xl">{match.result ?? 'Still being played'}</h2>
        <ul className="flex flex-wrap gap-2">
          {match.teams.map((team, i) => (
            <li
              key={team.code}
              className="figures flex items-center gap-2.5 rounded-full bg-white/30 py-1.5 pr-4 pl-1.5"
            >
              <Crest team={team} className="size-9" />
              <span className="font-medium">{team.city}</span>
              <span className="display text-xl">
                {match.scores[i] ? `${match.scores[i].runs}/${match.scores[i].wickets}` : '–'}
              </span>
            </li>
          ))}
        </ul>
      </section>
      <Scorecard match={state} balls={balls} summaries={summaries} />
      <Card>
        <RunRace match={state} className="h-80" />
      </Card>
      <Card>
        <CardHead title="Commentary" />
        <div className="mt-3">
          <Commentary match={state} balls={balls} summaries={[]} reactions={reactions} />
        </div>
      </Card>
    </div>
  );
}
