'use client';

import type { ClassicStory, Fixture, FixtureTeam } from '@krikbuzz/shared';
import { Dices, Play } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Crest } from '@/components/ui/crest';
import { PlayerPhoto } from '@/components/ui/player-photo';
import { playedOn, yearOf } from './classics';
import { TwoColours } from './poster';

function LineUp({ team }: { team: FixtureTeam }) {
  return (
    <Card>
      <h2 className="flex items-center gap-3 text-xl">
        <Crest team={team} className="size-10" />
        {team.name}
      </h2>
      <ul className="mt-4 grid grid-cols-4 gap-x-2 gap-y-4 sm:grid-cols-6 lg:grid-cols-4 xl:grid-cols-6">
        {team.lineup.map((name) => (
          <li key={name} className="grid justify-items-center gap-1.5 text-center">
            <PlayerPhoto name={name} colour={team.colour} className="size-15" />
            <span className="w-full text-sm leading-tight text-balance">{name}</span>
          </li>
        ))}
      </ul>
    </Card>
  );
}

interface IntroProps {
  fixture: Fixture;
  story: ClassicStory;
  tagline: string | undefined;
  onReplay: () => void;
  onFresh: () => void;
}

/** Before the first ball: who plays, and which of the two ways the fan wants to see it. */
export function Intro({ fixture, story, tagline, onReplay, onFresh }: IntroProps) {
  const { teams, venue, classic } = fixture;
  const [first, second] = teams;
  return (
    <div className="grid gap-3.5 *:min-w-0">
      <section className="relative isolate grid grid-cols-2 items-center justify-items-center gap-5 overflow-hidden rounded-[2rem] px-5 py-7 text-center text-ink lg:grid-cols-[1fr_auto_1fr] lg:py-10">
        <TwoColours teams={teams} />
        <Crest
          team={first}
          className="size-28 animate-pop justify-self-start sm:size-36 lg:size-40 lg:justify-self-center xl:size-52"
        />
        <Crest
          team={second}
          className="size-28 animate-pop justify-self-end sm:size-36 lg:order-last lg:size-40 lg:justify-self-center xl:size-52"
        />
        <div className="col-span-2 -mt-4 grid max-w-xl animate-rise gap-2 rounded-[1.75rem] bg-white/92 px-6 py-5 lg:col-span-1 lg:mt-0">
          <p className="figures font-medium">
            {classic && playedOn(classic.date)}, {venue}
          </p>
          <h1 className="text-4xl lg:text-5xl">{story.title}</h1>
          {tagline && <p className="text-lg leading-snug">{tagline}</p>}
          <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
            <Button variant="ink" className="min-h-14 text-base" onClick={onReplay}>
              <Play className="size-5 fill-current" /> As it happened
            </Button>
            <Button variant="butter" className="min-h-14 text-base" onClick={onFresh}>
              <Dices className="size-5" /> With a new ending
            </Button>
          </div>
          <p className="mt-1 text-sm">
            {classic && `Every ball of ${yearOf(classic.date)}`}, or the same players in a match
            nobody has seen yet.
          </p>
        </div>
      </section>
      <div className="grid gap-3.5 lg:grid-cols-2">
        <LineUp team={first} />
        <LineUp team={second} />
      </div>
    </div>
  );
}
