'use client';

import { POINTS_EXACT, POINTS_NEXT_TO_IT, type LeaderboardScope } from '@krikbuzz/shared';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardHead } from '@/components/ui/card';
import { Notice } from '@/components/ui/notice';
import { Segmented } from '@/components/ui/tabs';
import { useAuthPrompt } from '@/features/auth/prompt';
import { useUser } from '@/features/auth/session';
import { PredictCard } from '@/features/predictions/predict-card';
import { MyPredictions } from '@/features/predictions/my-predictions';
import { errorText } from '@/lib/api';
import { Board } from './board';
import { useLeaderboard } from './leaderboard';
import { MyPoints } from './my-points';

const SCOPES = [
  { value: 'match', label: 'This match' },
  { value: 'all', label: 'All time' },
] as const;

function HowItWorks() {
  return (
    <Card className="grid gap-3">
      <CardHead title="How points work" />
      <p className="text-muted">
        Before each over, guess how many runs it will bring: 0–5, 6–10 or 11 and more. The right one
        is worth {POINTS_EXACT} points and the one next to it {POINTS_NEXT_TO_IT}. Picks lock with
        the first ball of the over.
      </p>
      <Button
        variant="butter"
        className="justify-self-start"
        onClick={() => useAuthPrompt.setState({ reason: 'to get on the leaderboard', then: null })}
      >
        Create a free account
      </Button>
    </Card>
  );
}

export function FansScreen() {
  const user = useUser();
  const [scope, setScope] = useState<LeaderboardScope>('match');
  const { rows, me, error, refetch } = useLeaderboard(scope);

  return (
    <div className="mx-auto grid max-w-2xl items-start gap-3.5 *:min-w-0 lg:max-w-none lg:grid-cols-[24rem_1fr]">
      <div className="grid gap-3.5">
        {user && <MyPoints />}
        <PredictCard slips={false} linkToBoard={false} />
        <div className="hidden lg:grid">{user ? <MyPredictions /> : <HowItWorks />}</div>
      </div>
      <Card className="grid gap-3.5">
        <Segmented<LeaderboardScope>
          label="Leaderboard"
          options={SCOPES}
          value={scope}
          onChange={setScope}
        />
        {!rows && error ? (
          <Notice
            mood="hurt"
            title="The leaderboard didn't load"
            action={<Button onClick={() => void refetch()}>Try again</Button>}
          >
            {errorText(error)}
          </Notice>
        ) : rows?.length === 0 ? (
          <Notice mood="happy" title="It's wide open">
            Nobody has points {scope === 'match' ? 'in this match' : ''} yet. One good guess puts
            you on top.
          </Notice>
        ) : (
          <Board key={scope} rows={rows} me={me} top={20} detailed />
        )}
      </Card>
      <div className="grid lg:hidden">{user ? <MyPredictions /> : <HowItWorks />}</div>
    </div>
  );
}
