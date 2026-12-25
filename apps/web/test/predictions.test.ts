import type { MyPredictions, Prediction } from '@krikbuzz/shared';
import { QueryClient } from '@tanstack/react-query';
import { beforeEach, describe, expect, it } from 'vitest';
import { useSession } from '@/features/auth/session';
import { PREDICTIONS_KEY, settleOver, standingOf } from '@/features/predictions/predictions';
import { Game } from './support/game';

const pick = (change: Partial<Prediction> = {}): Prediction => ({
  id: 1,
  fixture: 1,
  innings: 1,
  over: 1,
  bucket: '6-10',
  status: 'open',
  points: null,
  createdAt: '2026-01-01T00:00:00.000Z',
  ...change,
});

describe('where a prediction stands', () => {
  it('waits, runs along with the over, and then shows the points', () => {
    const game = new Game();
    game.repeat(6);
    expect(standingOf(pick(), game.state)).toEqual({ kind: 'waiting' });
    game.bowl({ batRuns: 4 });
    expect(standingOf(pick(), game.state)).toEqual({ kind: 'running', runs: 4 });
    game.repeat(5, { batRuns: 1 });
    expect(standingOf(pick({ status: 'scored', points: 10 }), game.state)).toEqual({
      kind: 'scored',
      points: 10,
      runs: 9,
    });
  });

  it('is void when the innings ended before the over was bowled', () => {
    const game = new Game();
    for (let i = 0; i < 10; i++) game.wicket();
    expect(standingOf(pick({ over: 5 }), game.state)).toEqual({ kind: 'void' });
  });
});

describe('when an over ends', () => {
  let queryClient: QueryClient;
  const key = [PREDICTIONS_KEY, 'fan'];
  const over = { type: 'over', fixture: 1, innings: 1, over: 1, runs: 12, bucket: '11+' } as const;

  beforeEach(() => {
    queryClient = new QueryClient();
    useSession.setState({ user: { id: 'fan', name: 'Fan', email: 'f@x.dev', role: 'fan' } });
    queryClient.setQueryData<MyPredictions>(key, {
      predictions: [pick(), pick({ id: 2, over: 2 })],
      next: null,
    });
  });

  it('scores the pick for that over and leaves the others open', () => {
    expect(settleOver(queryClient, over)).toMatchObject({ id: 1, points: 3 });
    const { predictions } = queryClient.getQueryData<MyPredictions>(key)!;
    expect(predictions.map((p) => p.status)).toEqual(['scored', 'open']);
  });

  it('announces the points only once, even if the message comes again', () => {
    settleOver(queryClient, over);
    expect(settleOver(queryClient, over)).toBeNull();
  });

  it('has nothing to say to someone who made no pick', () => {
    expect(settleOver(queryClient, { ...over, over: 9 })).toBeNull();
    expect(settleOver(queryClient, { ...over, fixture: 2 })).toBeNull();
  });
});
