'use client';

import {
  formatOvers,
  runRate,
  strikeRate,
  surname,
  type InningsState,
  type TeamColour,
} from '@krikbuzz/shared';
import type { ReactNode } from 'react';
import { Card, CardHead, Skeleton } from '@/components/ui/card';
import { PlayerPhoto } from '@/components/ui/player-photo';
import { useCurrentInnings } from '@/features/live/store';
import { cn } from '@/lib/cn';

export const Th = ({ children, className }: { children: ReactNode; className?: string }) => (
  <th
    scope="col"
    className={cn(
      'py-1.5 pl-3 text-right text-sm font-normal text-muted first:pl-0 first:text-left',
      className,
    )}
  >
    {children}
  </th>
);

export const Td = ({ children, className }: { children: ReactNode; className?: string }) => (
  <td className={cn('py-1.5 pl-3 text-right', className)}>{children}</td>
);

interface PlayerProps {
  name: string;
  colour: TeamColour;
  children?: ReactNode;
}

const Player = ({ name, colour, children }: PlayerProps) => (
  <th scope="row" className="py-2 text-left font-semibold">
    <span className="flex items-center gap-2.5">
      <PlayerPhoto name={name} colour={colour} className="size-10" />
      <span className="truncate">{surname(name)}</span>
      {children}
    </span>
  </th>
);

function Partnership({ innings }: { innings: InningsState }) {
  const stand = innings.partnerships.at(-1)!;
  const lastOut = innings.falls.at(-1);
  return (
    <p className="mt-2 border-t border-line pt-3 text-sm text-muted">
      {stand.runs} from {stand.balls} together
      {lastOut && `. Last out: ${surname(lastOut.player)} at ${lastOut.runs}`}
    </p>
  );
}

/** Who is batting and bowling right now. */
export function AtTheCrease({ className }: { className?: string }) {
  const innings = useCurrentInnings();
  if (!innings) return <Skeleton className={cn('h-60 rounded-card', className)} />;

  const batters = innings.batters.filter(
    (b) => b.name === innings.striker || b.name === innings.nonStriker,
  );
  const bowler = innings.bowlers.find((b) => b.name === innings.bowler);

  return (
    <Card className={className}>
      <CardHead title="At the crease" />
      <table className="figures mt-1 w-full">
        <thead>
          <tr>
            <Th>Batter</Th>
            <Th>R</Th>
            <Th>B</Th>
            <Th>4s</Th>
            <Th>6s</Th>
            <Th>SR</Th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line border-t border-line">
          {batters.map((batter) => {
            const onStrike = batter.name === innings.striker;
            return (
              <tr key={batter.name}>
                <Player name={batter.name} colour={innings.batting.colour}>
                  {onStrike && (
                    <span className="size-2 shrink-0 rounded-full bg-coral">
                      <span className="sr-only">on strike</span>
                    </span>
                  )}
                </Player>
                <Td className="display text-xl">{batter.runs}</Td>
                <Td>{batter.balls}</Td>
                <Td>{batter.fours}</Td>
                <Td>{batter.sixes}</Td>
                <Td>{batter.balls > 0 ? strikeRate(batter.runs, batter.balls).toFixed(1) : '–'}</Td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {bowler && (
        <table className="figures mt-1 w-full">
          <thead>
            <tr>
              <Th>Bowler</Th>
              <Th>O</Th>
              <Th>M</Th>
              <Th>R</Th>
              <Th>W</Th>
              <Th>Econ</Th>
            </tr>
          </thead>
          <tbody className="border-t border-line">
            <tr>
              <Player name={bowler.name} colour={innings.bowling.colour} />
              <Td>{formatOvers(bowler.legalBalls)}</Td>
              <Td>{bowler.maidens}</Td>
              <Td>{bowler.runs}</Td>
              <Td className="display text-xl">{bowler.wickets}</Td>
              <Td>{runRate(bowler.runs, bowler.legalBalls).toFixed(2)}</Td>
            </tr>
          </tbody>
        </table>
      )}
      <Partnership innings={innings} />
    </Card>
  );
}
