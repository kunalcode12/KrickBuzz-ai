import {
  chaseOf,
  currentInnings,
  OVERS_PER_SIDE,
  runRate,
  type InningsState,
  type MatchState,
} from '@krikbuzz/shared';

const ALL_BALLS = OVERS_PER_SIDE * 6;
/** Too early to say anything sensible about the final total. */
const TOO_EARLY = 12;

/** The total this innings ends on if the scoring carries on at the same rate. */
export function onCourseFor(innings: InningsState): number | null {
  if (innings.legalBalls < TOO_EARLY || innings.closed) return null;
  return Math.round((innings.runs / innings.legalBalls) * ALL_BALLS);
}

/** The one line that sums up where the match stands. */
export function situation(match: MatchState): string {
  if (match.result) return match.result.text;
  const innings = currentInnings(match);
  const { city } = innings.batting;
  const chase = chaseOf(innings);
  if (chase && innings.legalBalls === 0) return `${city} need ${chase.need} to win`;
  if (chase) {
    const balls = `${chase.ballsLeft} ball${chase.ballsLeft === 1 ? '' : 's'}`;
    return `${city} need ${chase.need} from ${balls}`;
  }

  const total = onCourseFor(innings);
  if (total !== null) return `On course for ${total}`;
  const { wonBy, chose } = match.fixture.toss;
  const winner = match.fixture.teams.find((team) => team.code === wonBy);
  return `${winner?.city} won the toss and chose to ${chose}`;
}

export interface Pane {
  value: string;
  label: string;
}

/** The three small boxes under the score. */
export function panes(match: MatchState): Pane[] {
  const innings = currentInnings(match);
  const rate = {
    value: runRate(innings.runs, innings.legalBalls).toFixed(2),
    label: 'run rate',
  };
  const chase = chaseOf(innings);
  if (chase) {
    const other = match.innings[0]!;
    return [
      rate,
      { value: chase.requiredRate.toFixed(2), label: 'needed' },
      { value: `${other.runs}/${other.wickets}`, label: other.batting.city },
    ];
  }

  const recent = innings.overs.slice(-5);
  const stand = innings.partnerships.at(-1)!;
  return [
    rate,
    {
      value: String(recent.reduce((sum, over) => sum + over.runs, 0)),
      label: recent.length > 1 ? `last ${recent.length} overs` : 'this over',
    },
    { value: String(stand.runs), label: 'this stand' },
  ];
}

/** How many runs an over to expect from here: what is needed in a chase, the current rate if not. */
export function expectedRate(innings: InningsState): number | null {
  const chase = chaseOf(innings);
  if (chase) return chase.ballsLeft > 0 ? chase.requiredRate : null;
  return innings.legalBalls >= TOO_EARLY ? runRate(innings.runs, innings.legalBalls) : null;
}
