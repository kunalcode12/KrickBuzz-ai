'use client';

import type { MatchState, Prediction } from '@krikbuzz/shared';
import { Card, CardHead } from '@/components/ui/card';
import { useMatch } from '@/features/live/store';
import { cn } from '@/lib/cn';
import { bucketLabel, standingOf, useMyPredictions } from './predictions';

function PredictionRow({ prediction, match }: { prediction: Prediction; match: MatchState }) {
  const standing = standingOf(prediction, match);
  const team = match.innings[prediction.innings - 1]?.batting.city;
  const result = {
    waiting: 'Up next',
    running: 'Being bowled',
    scored: `+${standing.kind === 'scored' ? standing.points : 0}`,
    void: 'Not bowled',
  }[standing.kind];
  const runs = 'runs' in standing ? standing.runs : null;
  return (
    <li className="figures grid grid-cols-[1fr_auto] items-center gap-3 py-2.5">
      <span>
        <span className="font-medium">
          Over {prediction.over + 1}
          {team && `, ${team}`}
        </span>
        <span className="block text-sm text-muted">
          You said {bucketLabel(prediction.bucket)}
          {runs !== null && `, it ${standing.kind === 'running' ? 'has' : 'went for'} ${runs}`}
          {standing.kind === 'running' && ' so far'}
        </span>
      </span>
      <span
        className={cn(
          'rounded-full px-3 py-1 font-medium',
          standing.kind === 'scored' && standing.points > 0
            ? 'bg-butter text-ink'
            : 'bg-sunken text-muted',
        )}
      >
        {result}
      </span>
    </li>
  );
}

export function MyPredictions() {
  const match = useMatch();
  const { data } = useMyPredictions();
  if (!match || !data) return null;
  const mine = data.predictions.filter((p) => p.fixture === match.fixture.number);
  return (
    <Card>
      <CardHead title="Your picks this match" />
      {mine.length === 0 ? (
        <p className="mt-2 text-muted">None yet. Pick a number for the next over to get going.</p>
      ) : (
        <ol className="mt-1 divide-y divide-line">
          {mine.toReversed().map((prediction) => (
            <PredictionRow key={prediction.id} prediction={prediction} match={match} />
          ))}
        </ol>
      )}
    </Card>
  );
}
