'use client';

import {
  formatOvers,
  type Ball,
  type InningsState,
  type InningsSummary,
  type MatchState,
} from '@krikbuzz/shared';
import { useState } from 'react';
import { Crest } from '@/components/ui/crest';
import { Segmented } from '@/components/ui/tabs';
import { StoryCard } from '@/features/commentary/story-card';
import { useIsWide } from '@/lib/hooks';
import { FieldMap } from './field-map';
import { BattingTable, BowlingTable, Partnerships } from './innings-tables';

interface ScorecardProps {
  match: MatchState;
  balls: Ball[];
  summaries: InningsSummary[];
}

function InningsColumn({
  innings,
  balls,
  summaries,
}: { innings: InningsState } & Omit<ScorecardProps, 'match'>) {
  const { batting } = innings;
  const summary = summaries.find((s) => s.innings === innings.number);
  return (
    <section
      aria-label={`${batting.name} innings`}
      className="grid content-start gap-3.5 *:min-w-0"
    >
      <header className="flex items-center gap-3.5 px-1 pt-1">
        <Crest team={batting} className="size-12" />
        <h2 className="flex-1 text-xl leading-tight">{batting.name}</h2>
        <p className="figures text-right">
          <span className="display text-3xl">
            {innings.runs}/{innings.wickets}
          </span>{' '}
          <span className="text-muted">{formatOvers(innings.legalBalls)}</span>
        </p>
      </header>
      {summary && <StoryCard summary={summary} city={batting.city} />}
      <BattingTable innings={innings} />
      <BowlingTable innings={innings} />
      <Partnerships innings={innings} />
      <FieldMap innings={innings} balls={balls} />
    </section>
  );
}

/** The full card of a match. Both innings side by side when there is room, one at a time if not. */
export function Scorecard({ match, balls, summaries }: ScorecardProps) {
  const wide = useIsWide();
  // Follows the innings being played until the fan chooses one.
  const [chosen, setChosen] = useState<string | null>(null);
  const value = chosen ?? String(match.innings.length);
  const shown = wide ? match.innings : [match.innings[Number(value) - 1] ?? match.innings.at(-1)!];

  return (
    <div className="grid gap-3.5">
      {!wide && match.innings.length > 1 && (
        <Segmented
          label="Innings"
          value={value}
          onChange={setChosen}
          tone="page"
          options={match.innings.map((innings) => ({
            value: String(innings.number),
            label: innings.batting.city,
          }))}
        />
      )}
      <div className="grid gap-x-5 gap-y-3.5 lg:grid-cols-2">
        {shown.map((innings) => (
          <InningsColumn
            key={innings.number}
            innings={innings}
            balls={balls}
            summaries={summaries}
          />
        ))}
      </div>
    </div>
  );
}
