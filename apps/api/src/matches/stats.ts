import {
  BALLS_PER_OVER,
  formatOvers,
  runRate,
  WICKETS_PER_SIDE,
  type BatterLine,
  type BowlerLine,
  type InningsState,
  type OverLine,
  type Partnership,
} from '@krikbuzz/shared';

/* Questions we ask about an innings in more than one place. */

export const plural = (n: number, word: string, many = `${word}s`) =>
  `${n} ${n === 1 ? word : many}`;

const sum = (numbers: number[]) => numbers.reduce((a, b) => a + b, 0);

export const battersByRuns = (innings: InningsState): BatterLine[] =>
  [...innings.batters].sort((a, b) => b.runs - a.runs || a.balls - b.balls);

export const bowlersByWickets = (innings: InningsState): BowlerLine[] =>
  [...innings.bowlers].sort((a, b) => b.wickets - a.wickets || a.runs - b.runs);

export const economy = (bowler: BowlerLine) => runRate(bowler.runs, bowler.legalBalls);

const SHORTHAND: [scorecard: RegExp, words: string][] = [
  [/^c & b (.+)$/, 'caught and bowled by $1'],
  [/^c sub b (.+)$/, 'caught by a substitute off the bowling of $1'],
  [/^c (.+) b (.+)$/, 'caught by $1 off the bowling of $2'],
  [/^st (.+) b (.+)$/, 'stumped by $1 off the bowling of $2'],
  [/^lbw b (.+)$/, 'lbw to $1'],
  [/^b (.+)$/, 'bowled by $1'],
  [/^hit wicket b (.+)$/, 'hit wicket off the bowling of $1'],
  [/^run out \((.+)\)$/, 'run out by $1'],
];

/** "c Brar b Cheema" in words. A scorecard has no room for them, but a model may misread it. */
export function howOut(dismissal: string): string {
  const known = SHORTHAND.find(([scorecard]) => scorecard.test(dismissal));
  return known ? dismissal.replace(...known) : dismissal;
}

/** ", a fifty" for 52: people say it that way, so it has to be among the facts. */
export const landmark = (runs: number) =>
  runs >= 100 ? ', a hundred' : runs >= 50 ? ', a fifty' : '';

/** For example "3/24". */
export const figures = (bowler: BowlerLine) => `${bowler.wickets}/${bowler.runs}`;

export const biggestPartnership = (innings: InningsState): Partnership =>
  innings.partnerships.reduce((best, next) => (next.runs > best.runs ? next : best));

export const boundaries = (innings: InningsState) => ({
  fours: sum(innings.batters.map((b) => b.fours)),
  sixes: sum(innings.batters.map((b) => b.sixes)),
});

export const dotBalls = (innings: InningsState) => sum(innings.bowlers.map((b) => b.dots));

export const totalOf = (overs: OverLine[]) => ({
  runs: sum(overs.map((o) => o.runs)),
  wickets: sum(overs.map((o) => o.wickets)),
});

export const PHASES = {
  powerplay: { label: 'the powerplay', from: 0, to: 5 },
  middle: { label: 'the middle overs', from: 6, to: 14 },
  death: { label: 'the death overs', from: 15, to: 19 },
} as const;
export type PhaseName = keyof typeof PHASES;

export function phase(innings: InningsState, name: PhaseName) {
  const { from, to } = PHASES[name];
  const overs = innings.overs.filter((o) => o.over >= from && o.over <= to);
  return overs.length === 0
    ? null
    : { ...totalOf(overs), complete: overs.at(-1)!.over === to && overs.at(-1)!.complete };
}

/** The score after the same number of legal balls, to compare a chase with the first innings. */
export function scoreAt(innings: InningsState, legalBalls: number): string | null {
  if (legalBalls % BALLS_PER_OVER !== 0 || legalBalls === 0) return null;
  const over = innings.overs[legalBalls / BALLS_PER_OVER - 1];
  return over?.complete ? `${over.total.runs}/${over.total.wickets}` : null;
}

/** "1 over", "4 overs" or "3.2 overs", the way people say it. Takes legal balls, or "4.0". */
export function oversText(overs: number | string): string {
  const label = (typeof overs === 'number' ? formatOvers(overs) : overs).replace(/\.0$/, '');
  return `${label} ${label === '1' ? 'over' : 'overs'}`;
}

export const scoreOf = (innings: InningsState) =>
  innings.wickets === WICKETS_PER_SIDE
    ? `${innings.runs} all out`
    : `${innings.runs}/${innings.wickets}`;
