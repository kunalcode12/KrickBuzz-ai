import { replay, type Recording } from '@krikbuzz/shared';
import { createStore } from 'zustand';
import { InTheAir } from '@/features/live/in-the-air';
import { receive } from '@/features/live/live-data';
import { createMatchStore } from '@/features/live/store';

/** A little calmer than the live match. Whoever is in a hurry picks another speed. */
const BALL_MS = 3_000;
const OVERS = 40;

export const SPEEDS = [1, 2, 4] as const;
export type Speed = (typeof SPEEDS)[number];

interface PlaybackState {
  /** How many balls have been bowled. */
  at: number;
  playing: boolean;
  speed: Speed;
}

/**
 * Plays a match that is already known to the end. It fills a store of its own, so the scoreboard,
 * the commentary and the stadium can't tell it from the live match.
 */
export class Playback {
  readonly store = createMatchStore('replay');
  readonly state = createStore<PlaybackState>()(() => ({ at: 0, playing: false, speed: 1 }));

  /** The number of the first ball of each of the 40 overs. */
  private readonly starts: number[];
  private timer: ReturnType<typeof setTimeout> | undefined;
  private readonly air = new InTheAir(
    (message) => (message.type === 'ball' && this.store.getState().bowl?.(message)) || 0,
    (message) => {
      const { data } = this.store.getState();
      const next = data && receive(data, message);
      if (next && next !== 'stale') this.store.setState({ data: next });
    },
  );

  constructor(readonly recording: Recording) {
    const { balls } = recording;
    this.starts = Array.from({ length: OVERS + 1 }, (_, over) => {
      const first = balls.findIndex((ball) => (ball.innings - 1) * 20 + ball.over >= over);
      return first === -1 ? balls.length : first;
    });
    this.seek(0);
  }

  play(): void {
    if (this.isOver) this.seek(0);
    this.change({ playing: true });
  }

  pause(): void {
    this.change({ playing: false });
  }

  toggle(): void {
    if (this.state.getState().playing) this.pause();
    else this.play();
  }

  setSpeed(speed: Speed): void {
    this.change({ speed });
  }

  get isOver(): boolean {
    return this.state.getState().at >= this.recording.balls.length;
  }

  /** Counted through both innings, from 0 to 40. It does not give away how long the match lasts. */
  get over(): number {
    const { at } = this.state.getState();
    const after = this.starts.findIndex((start) => start > at);
    return after === -1 ? OVERS : after - 1;
  }

  goToOver(over: number): void {
    this.seek(this.starts[Math.max(0, Math.min(OVERS, over))]!);
  }

  nextOver(): void {
    const { at } = this.state.getState();
    this.seek(this.starts.find((start) => start > at) ?? this.recording.balls.length);
  }

  /** To the start of this over, or of the one before when this one has only just begun. */
  lastOver(): void {
    const { at } = this.state.getState();
    this.seek(this.starts.findLast((start) => start < at - 1) ?? 0);
  }

  /** Stops right before the next wicket falls, so that it can be watched. */
  goToNextWicket(): void {
    const { at } = this.state.getState();
    const { balls } = this.recording;
    const next = balls.findIndex((ball, i) => i > at && ball.wicket);
    this.seek(next === -1 ? balls.length : next);
  }

  /** Shows the match as it stood after this many balls. */
  seek(at: number): void {
    this.air.clear();
    const { fixture, balls } = this.recording;
    const shown = balls.slice(0, at);
    this.store.getState().load(
      {
        state: replay(fixture, shown),
        balls: shown,
        summaries: [],
        viewers: 1,
        reactions: {},
        cheers: [0, 0],
      },
      null,
    );
    this.state.setState({ at });
    this.schedule();
  }

  private change(next: Partial<PlaybackState>): void {
    this.state.setState(next);
    const { playing, speed } = this.state.getState();
    this.store.setState({ pace: playing ? speed : 0 });
    this.schedule();
  }

  private schedule(): void {
    clearTimeout(this.timer);
    const { playing, speed } = this.state.getState();
    if (playing) this.timer = setTimeout(() => this.bowl(), BALL_MS / speed);
  }

  private bowl(): void {
    const { at } = this.state.getState();
    const ball = this.recording.balls[at];
    if (!ball) {
      this.pause();
      return;
    }
    this.state.setState({ at: at + 1 });
    this.air.take(ball);
    this.schedule();
  }
}
