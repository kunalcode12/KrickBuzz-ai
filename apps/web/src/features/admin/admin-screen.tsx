'use client';

import {
  FORCED_OUTCOMES,
  type Ball,
  type ForcedOutcome,
  type ServerStatus as Status,
} from '@krikbuzz/shared';
import { useMutation, useQuery } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardHead, Skeleton } from '@/components/ui/card';
import { Notice } from '@/components/ui/notice';
import { Segmented } from '@/components/ui/tabs';
import { toast } from '@/components/ui/toast';
import { useAuthPrompt } from '@/features/auth/prompt';
import { useUser } from '@/features/auth/session';
import { CompactScoreboard } from '@/features/scoreboard/scoreboard';
import { api, errorText } from '@/lib/api';
import { LIVE_MATCH } from '@/lib/env';

const REFRESH_MS = 5_000;

const OUTCOME_LABELS: Record<ForcedOutcome, string> = {
  dot: 'Dot ball',
  single: 'Single',
  four: 'Four',
  six: 'Six',
  wicket: 'Wicket',
  wide: 'Wide',
  noball: 'No ball',
};

const REDIS_LABELS: Record<Status['redis'], string> = {
  off: 'Not used',
  connected: 'Connected',
  reconnecting: 'Reconnecting',
};

const COUNTS = [
  { value: '1', label: '1 ball' },
  { value: '3', label: '3 balls' },
  { value: '6', label: '6 balls' },
] as const;

function Simulator() {
  const [count, setCount] = useState<(typeof COUNTS)[number]['value']>('1');
  const bowl = useMutation({
    mutationFn: (outcome?: ForcedOutcome) =>
      api<{ balls: Ball[] }>(`/api/matches/${LIVE_MATCH}/simulate`, {
        method: 'POST',
        body: { balls: Number(count), outcome },
      }),
    onSuccess: ({ balls }) =>
      toast(`Bowled ${balls.length}. ${balls.at(-1)?.commentary ?? ''}`, 'good'),
    onError: (error) => toast(errorText(error), 'bad'),
  });

  return (
    <Card className="grid content-start gap-4">
      <CardHead title="Bowl right now" />
      <p className="text-muted">
        Adds balls to the live match for everyone, on top of the automatic ones.
      </p>
      <Segmented label="How many" options={COUNTS} value={count} onChange={setCount} />
      <div className="flex flex-wrap gap-2">
        <Button busy={bowl.isPending} onClick={() => bowl.mutate(undefined)}>
          Let it decide
        </Button>
        {FORCED_OUTCOMES.map((outcome) => (
          <Button
            key={outcome}
            variant="soft"
            disabled={bowl.isPending}
            onClick={() => bowl.mutate(outcome)}
          >
            {OUTCOME_LABELS[outcome]}
          </Button>
        ))}
      </div>
    </Card>
  );
}

const upTime = (seconds: number) =>
  seconds < 3600 ? `${Math.floor(seconds / 60)} min` : `${Math.floor(seconds / 3600)} h`;

const Fact = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="rounded-2xl bg-sunken px-3.5 py-2.5">
    <dd className="display figures truncate text-2xl leading-tight">{children}</dd>
    <dt className="text-sm text-muted">{label}</dt>
  </div>
);

function ServerStatus() {
  const { data, error } = useQuery({
    queryKey: ['admin-status'],
    queryFn: ({ signal }) => api<Status>('/api/admin/status', { signal }),
    refetchInterval: REFRESH_MS,
  });
  if (error) return <Card className="text-muted">{errorText(error)}</Card>;
  if (!data) return <Skeleton className="h-64 rounded-card" />;

  return (
    <>
      <Card className="grid content-start gap-4">
        <CardHead title="Server">
          <span className="truncate text-muted">
            {data.server}, up {upTime(data.upSeconds)}
          </span>
        </CardHead>
        <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Fact label="fans watching">{data.viewers.everywhere}</Fact>
          <Fact label="on this server">{data.viewers.here}</Fact>
          <Fact label="balls bowled">{data.lastSeq.toLocaleString()}</Fact>
          <Fact label="last ball">{Math.round(data.secondsSinceBall)} s ago</Fact>
          <Fact label="who bowls">{data.bowling ? 'This server' : 'Another one'}</Fact>
          <Fact label="Redis">{REDIS_LABELS[data.redis]}</Fact>
          <Fact label="other servers">{data.otherServers}</Fact>
          <Fact label="memory">{Math.round(data.memoryMb)} MB</Fact>
        </dl>
      </Card>
      <Card className="grid gap-4 lg:col-span-2">
        <CardHead title="AI requests today" />
        {data.ai.length === 0 && (
          <p className="text-muted">
            No AI keys are set. Commentary and answers are computed from the scorecard instead.
          </p>
        )}
        <ul className="grid gap-x-8 gap-y-3.5 sm:grid-cols-2 lg:grid-cols-3">
          {data.ai.map((model) => (
            <li key={model.model} className="figures grid gap-1.5">
              <p className="flex justify-between gap-4">
                <span className="truncate">{model.model}</span>
                <span className="shrink-0 text-muted">
                  {model.paused && 'Resting, '}
                  {model.usedToday} of {model.perDay}
                </span>
              </p>
              <div className="h-2 overflow-hidden rounded-full bg-sunken">
                <div
                  className="h-full rounded-full bg-violet"
                  style={{ width: `${Math.min(100, (model.usedToday / model.perDay) * 100)}%` }}
                />
              </div>
            </li>
          ))}
        </ul>
      </Card>
    </>
  );
}

/** The API checks the role on every call. This only decides what is worth showing. */
export function AdminScreen() {
  const user = useUser();
  if (user?.role !== 'admin') {
    return (
      <Notice
        mood="lost"
        title="This page is for admins"
        action={
          !user && (
            <Button onClick={() => useAuthPrompt.setState({ reason: 'as an admin', then: null })}>
              Sign in
            </Button>
          )
        }
      >
        {user
          ? 'Your account does not have the admin role.'
          : 'Sign in with the admin account to continue.'}
      </Notice>
    );
  }
  return (
    <div className="grid gap-3.5 *:min-w-0 lg:grid-cols-2">
      <CompactScoreboard className="lg:col-span-2" />
      <Simulator />
      <ServerStatus />
    </div>
  );
}
