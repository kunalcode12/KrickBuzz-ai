import type { ClassicStory, LiveMessage, Recording } from '@krikbuzz/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Playback } from '@/features/classics/playback';
import { InTheAir } from '@/features/live/in-the-air';
import { fixture, Game } from './support/game';

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

describe('a ball in the air', () => {
  const landed: number[] = [];
  /** Every ball needs as long as its runs say, in milliseconds. */
  const air = new InTheAir(
    (message) => (message.type === 'ball' ? message.batRuns * 100 : 0),
    (message) => landed.push(message.type === 'ball' ? message.seq : -1),
  );
  const viewers: LiveMessage = { type: 'viewers', count: 5 };
  beforeEach(() => void (landed.length = 0));

  it('makes everything behind it wait, and keeps the order', () => {
    const game = new Game();
    air.take(game.bowl({ batRuns: 6 }));
    air.take(viewers);
    air.take(game.bowl({ batRuns: 1 }));
    air.take(viewers);
    expect(landed).toEqual([]);
    vi.advanceTimersByTime(600);
    expect(landed).toEqual([1, -1]);
    vi.advanceTimersByTime(100);
    expect(landed).toEqual([1, -1, 2, -1]);
  });

  it('holds nothing back when there is nothing to watch', () => {
    air.take(new Game().bowl());
    air.take(viewers);
    expect(landed).toEqual([1, -1]);
  });

  it('forgets what was on its way when the match is loaded again', () => {
    air.take(new Game().bowl({ batRuns: 6 }));
    air.take(viewers);
    air.clear();
    vi.advanceTimersByTime(5_000);
    expect(landed).toEqual([]);
    air.take(viewers);
    expect(landed).toEqual([-1]);
  });
});

describe('a replay', () => {
  /** Agra make 20 and lose two wickets. Bhopal need eleven balls to beat that. */
  function recording(): Recording {
    const game = new Game();
    game.repeat(20, { batRuns: 1 });
    game.wicket();
    game.repeat(30);
    game.wicket();
    game.repeat(68);
    game.repeat(11, { batRuns: 2 });
    const story = {} as ClassicStory;
    return { fixture: fixture(), balls: game.balls, story };
  }

  const open = () => {
    const playback = new Playback(recording());
    const score = () => {
      const innings = playback.store.getState().data!.match.innings.at(-1)!;
      return [innings.number, innings.runs, innings.wickets, innings.legalBalls];
    };
    return { playback, score };
  };

  it('bowls a ball every three seconds, and faster when asked to', () => {
    const { playback, score } = open();
    playback.play();
    vi.advanceTimersByTime(6_000);
    expect(score()).toEqual([1, 2, 0, 2]);
    playback.setSpeed(4);
    vi.advanceTimersByTime(3_000);
    expect(score()).toEqual([1, 6, 0, 6]);
    playback.pause();
    vi.advanceTimersByTime(60_000);
    expect(score()).toEqual([1, 6, 0, 6]);
  });

  it('jumps by overs, and back again', () => {
    const { playback, score } = open();
    playback.goToOver(3);
    expect(score()).toEqual([1, 18, 0, 18]);
    playback.nextOver();
    expect(playback.over).toBe(4);
    playback.lastOver();
    expect(playback.over).toBe(3);
    playback.goToOver(21);
    expect(score()).toEqual([2, 12, 0, 6]);
  });

  it('stops right before a wicket, so that it can be watched', () => {
    const { playback, score } = open();
    playback.play();
    playback.goToNextWicket();
    expect(score()).toEqual([1, 20, 0, 20]);
    vi.advanceTimersByTime(3_000);
    expect(score()).toEqual([1, 20, 1, 21]);
    playback.goToNextWicket();
    expect(score()).toEqual([1, 20, 1, 51]);
    // There is no third one, so this is the end of the match.
    vi.advanceTimersByTime(3_000);
    playback.goToNextWicket();
    expect(playback.isOver).toBe(true);
  });

  it('stops by itself at the end, and starts from the top after that', () => {
    const { playback, score } = open();
    playback.goToOver(21);
    playback.play();
    playback.setSpeed(4);
    vi.advanceTimersByTime(60_000);
    expect(playback.isOver).toBe(true);
    expect(playback.state.getState().playing).toBe(false);
    expect(playback.store.getState().data!.match.result?.winner).toBe('BBB');
    playback.play();
    expect(score()).toEqual([1, 0, 0, 0]);
  });

  it('waits for the stadium before it tells what happened', () => {
    const { playback, score } = open();
    playback.store.setState({ bowl: () => 700 });
    playback.play();
    vi.advanceTimersByTime(3_600);
    expect(score()).toEqual([1, 0, 0, 0]);
    vi.advanceTimersByTime(200);
    expect(score()).toEqual([1, 1, 0, 1]);
  });
});
