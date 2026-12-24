import type { Ball, InningsState } from '@krikbuzz/shared';

/** What a ball was, as far as a commentator's feelings are concerned. */
export type BallEvent =
  | 'hundred'
  | 'fifty'
  | 'six'
  | 'four'
  | 'bowled'
  | 'caught'
  | 'behind'
  | 'lbw'
  | 'stumped'
  | 'runOut'
  | 'hitWicket'
  | 'noball'
  | 'wide'
  | 'bye'
  | 'three'
  | 'two'
  | 'single'
  | 'beaten'
  | 'dot';

export type Mood = 'calm' | 'happy' | 'thrilled' | 'shocked' | 'cross';

const WICKETS = {
  bowled: 'bowled',
  caught: 'caught',
  lbw: 'lbw',
  stumped: 'stumped',
  'run out': 'runOut',
  'hit wicket': 'hitWicket',
} as const;

/** A fifty or a hundred that somebody reached with this very ball. */
export interface Milestone {
  mark: 50 | 100;
  runs: number;
  balls: number;
}

/** `runs` and `balls` are what the batter has once this ball counts. */
export function milestoneOf(ball: Ball, runs: number, balls: number): Milestone | null {
  const before = runs - ball.batRuns;
  if (before < 100 && runs >= 100) return { mark: 100, runs, balls };
  if (before < 50 && runs >= 50) return { mark: 50, runs, balls };
  return null;
}

/** The same for the newest ball, looked up in the innings it has just been added to. */
export function newestMilestone(ball: Ball, innings: InningsState): Milestone | null {
  const batter = innings.batters.find((line) => line.name === ball.batter);
  return batter ? milestoneOf(ball, batter.runs, batter.balls) : null;
}

export function eventOf(ball: Ball, milestone: Milestone | null): BallEvent {
  const { wicket, batRuns, extraType, detail } = ball;
  if (wicket) {
    const isBehind = wicket.kind === 'caught' && detail.region === 'behind the stumps';
    return isBehind ? 'behind' : WICKETS[wicket.kind];
  }
  if (milestone) return milestone.mark === 100 ? 'hundred' : 'fifty';
  if (batRuns === 6) return 'six';
  if (batRuns === 4) return 'four';
  if (extraType === 'noball') return 'noball';
  if (extraType === 'wide') return 'wide';
  if (extraType) return 'bye';
  if (batRuns >= 3) return 'three';
  if (batRuns === 2) return 'two';
  if (batRuns === 1) return 'single';
  return detail.shot === 'swung at and missed' ? 'beaten' : 'dot';
}

/** Worth a card of its own in the commentary, and worth cutting somebody off for. */
export const isBig = (event: BallEvent): boolean => BIG.has(event);

const BIG = new Set<BallEvent>([
  'hundred',
  'fifty',
  'six',
  'four',
  'bowled',
  'caught',
  'behind',
  'lbw',
  'stumped',
  'runOut',
  'hitWicket',
]);

const MOODS: Record<BallEvent, Mood> = {
  hundred: 'thrilled',
  fifty: 'thrilled',
  six: 'thrilled',
  four: 'happy',
  bowled: 'shocked',
  caught: 'shocked',
  behind: 'shocked',
  lbw: 'shocked',
  stumped: 'shocked',
  runOut: 'shocked',
  hitWicket: 'shocked',
  noball: 'cross',
  wide: 'cross',
  bye: 'calm',
  three: 'happy',
  two: 'calm',
  single: 'calm',
  beaten: 'shocked',
  dot: 'calm',
};

export const moodFor = (event: BallEvent): Mood => MOODS[event];
