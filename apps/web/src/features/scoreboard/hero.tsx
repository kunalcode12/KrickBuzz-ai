'use client';

import {
  currentInnings,
  formatOvers,
  runRate,
  surname,
  type InningsState,
  type TeamColour,
} from '@krikbuzz/shared';
import { Crest } from '@/components/ui/crest';
import { PlayerPhoto } from '@/components/ui/player-photo';
import { Skeleton } from '@/components/ui/card';
import { useMatch } from '@/features/live/store';
import { cn } from '@/lib/cn';
import { Backdrop } from './backdrop';
import { MomentOverlay } from './moment';
import { OverStrip } from './over-strip';
import { RunsPerOver } from './runs-per-over';
import { Morph, Score, SURFACE, Viewers } from './scoreboard';
import { panes, situation } from './situation';
import { SavedCopyNote, StatusPill } from './status-pill';

interface DuellistProps {
  name: string;
  colour: TeamColour;
  role: string;
  figure: string;
  detail: string;
}

function Duellist({ name, colour, role, figure, detail }: DuellistProps) {
  return (
    <div key={name} className="grid w-[clamp(6.5rem,17cqw,10rem)] animate-pop justify-items-center">
      <PlayerPhoto
        name={name}
        colour={colour}
        className="size-[clamp(5.5rem,14.5cqw,8.75rem)] shadow-[0_0_0_5px_#fff]"
      />
      <p className="display mt-3 max-w-full truncate text-[1.45rem] leading-none">
        <span className="sr-only">{role}: </span>
        {surname(name)}
      </p>
      <p className="figures mt-1.5 font-medium">
        <span className="display text-2xl leading-none">{figure}</span> {detail}
      </p>
    </div>
  );
}

/** The batter and the bowler who face each other right now. */
function FaceOff({ innings }: { innings: InningsState }) {
  const batter = innings.batters.find((line) => line.name === innings.striker);
  const bowler = innings.bowlers.find((line) => line.name === innings.bowler);
  return (
    <div className="flex items-start justify-end gap-[1.6cqw]">
      {batter && (
        <Duellist
          key={batter.name}
          name={batter.name}
          colour={innings.batting.colour}
          role="On strike"
          figure={String(batter.runs)}
          detail={`(${batter.balls})`}
        />
      )}
      {batter && bowler && (
        <span aria-hidden className="display mt-[5.4cqw] text-xl">
          v
        </span>
      )}
      {bowler && (
        <Duellist
          key={bowler.name}
          name={bowler.name}
          colour={innings.bowling.colour}
          role="Bowling"
          figure={`${bowler.wickets}/${bowler.runs}`}
          detail={`(${formatOvers(bowler.legalBalls)})`}
        />
      )}
    </div>
  );
}

/** The score on a big screen: huge, with the two players who matter and every over so far. */
export function Hero({ className }: { className?: string }) {
  const match = useMatch();
  if (!match) return <Skeleton className={cn('h-120 rounded-[2rem]', className)} />;
  const innings = currentInnings(match);
  const [, second, third] = panes(match);
  const facts = [
    { value: formatOvers(innings.legalBalls), label: 'overs' },
    { value: runRate(innings.runs, innings.legalBalls).toFixed(2), label: 'run rate' },
    second!,
    third!,
  ];

  return (
    <Morph>
      <section
        aria-label="Live score"
        data-team={innings.batting.colour}
        className={cn(SURFACE, '[container-type:inline-size]', className)}
      >
        <Backdrop team={innings.batting} />
        <div className="grid gap-5 p-6">
          <div className="flex items-center justify-between gap-4 font-medium">
            <div className="flex min-w-0 items-center gap-3">
              <StatusPill />
              <Crest team={innings.batting} className="size-9" />
              <span className="display truncate text-xl">
                {innings.batting.city}
                <span className="font-sans text-base">
                  , {innings.number === 1 ? '1st' : '2nd'} innings
                </span>
              </span>
            </div>
            <Viewers />
          </div>
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-6">
            <div className="grid gap-4">
              <Score match={match} className="text-[clamp(6.5rem,19cqw,12rem)]" />
              <p className="display text-[clamp(1.5rem,3.1cqw,2rem)] leading-tight">
                {situation(match)}
              </p>
              <OverStrip innings={innings} seq={match.lastSeq} className="text-xl" />
            </div>
            <FaceOff innings={innings} />
          </div>
          <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-6 border-t-2 border-ink/12 pt-4">
            <RunsPerOver innings={innings} className="h-36" />
            <dl className="grid w-[clamp(11rem,26cqw,17rem)] grid-cols-2 gap-2">
              {facts.map(({ value, label }) => (
                <div
                  key={label}
                  className="grid content-center rounded-2xl bg-white/28 px-3.5 py-1.5"
                >
                  <dd className="display figures text-[1.5rem] leading-tight">{value}</dd>
                  <dt className="truncate text-sm font-medium">{label}</dt>
                </div>
              ))}
            </dl>
          </div>
          <SavedCopyNote />
        </div>
        <MomentOverlay />
      </section>
    </Morph>
  );
}
