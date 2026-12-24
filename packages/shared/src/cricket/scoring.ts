import { surname } from './players';
import type {
  Ball,
  BallMark,
  BatterLine,
  BowlerLine,
  Delivery,
  ExtraType,
  Extras,
  Fixture,
  FixtureTeam,
  InningsNumber,
  InningsState,
  MatchResult,
  MatchState,
  OverLine,
  OverRef,
  Partnership,
  ScoreLine,
  Wicket,
} from './types';

export const BALLS_PER_OVER = 6;
export const OVERS_PER_SIDE = 20;
export const WICKETS_PER_SIDE = 10;
const MAX_LEGAL_BALLS = BALLS_PER_OVER * OVERS_PER_SIDE;

const round2 = (n: number) => Math.round(n * 100) / 100;

export const isLegal = (extraType: ExtraType | null) =>
  extraType !== 'wide' && extraType !== 'noball';

export const formatOvers = (legalBalls: number) =>
  `${Math.floor(legalBalls / BALLS_PER_OVER)}.${legalBalls % BALLS_PER_OVER}`;

export const runRate = (runs: number, legalBalls: number) =>
  legalBalls === 0 ? 0 : round2((runs * BALLS_PER_OVER) / legalBalls);

export const strikeRate = (runs: number, balls: number) =>
  balls === 0 ? 0 : round2((runs * 100) / balls);

export const extrasTotal = (e: Extras) => e.wides + e.noBalls + e.byes + e.legByes;

export function scoreLine(innings: InningsState): ScoreLine {
  return {
    runs: innings.runs,
    wickets: innings.wickets,
    overs: formatOvers(innings.legalBalls),
    legalBalls: innings.legalBalls,
    runRate: runRate(innings.runs, innings.legalBalls),
  };
}

export function dismissalText(wicket: Wicket, bowler: string): string {
  const by = surname(bowler);
  const fielder = wicket.fielder ? surname(wicket.fielder) : null;
  switch (wicket.kind) {
    case 'bowled':
      return `b ${by}`;
    case 'lbw':
      return `lbw b ${by}`;
    case 'caught':
      return wicket.fielder === bowler ? `c & b ${by}` : `c ${fielder} b ${by}`;
    case 'stumped':
      return `st ${fielder} b ${by}`;
    case 'hit wicket':
      return `hit wicket b ${by}`;
    case 'run out':
      return fielder ? `run out (${fielder})` : 'run out';
  }
}

/** The label shown in a ball circle: 0, 1, 4, 6, W, wd, 2lb... */
export function ballMark(
  d: Pick<Delivery, 'batRuns' | 'extras' | 'extraType' | 'wicket'>,
): BallMark {
  if (d.wicket) return { label: 'W', kind: 'wicket' };
  switch (d.extraType) {
    case 'wide':
      return { label: d.extras > 1 ? `${d.extras}wd` : 'wd', kind: 'extra' };
    case 'noball':
      return { label: d.batRuns > 0 ? `${d.batRuns}nb` : 'nb', kind: 'extra' };
    case 'bye':
      return { label: `${d.extras}b`, kind: 'extra' };
    case 'legbye':
      return { label: `${d.extras}lb`, kind: 'extra' };
  }
  if (d.batRuns === 6) return { label: '6', kind: 'six' };
  if (d.batRuns === 4) return { label: '4', kind: 'four' };
  return { label: String(d.batRuns), kind: d.batRuns === 0 ? 'dot' : 'run' };
}

const newBatter = (name: string): BatterLine => ({
  name,
  runs: 0,
  balls: 0,
  fours: 0,
  sixes: 0,
  dismissal: null,
});

const newPartnership = (wicket: number, a: string, b: string): Partnership => ({
  wicket,
  batters: [a, b],
  runs: 0,
  balls: 0,
});

export function startInnings(
  number: InningsNumber,
  batting: FixtureTeam,
  bowling: FixtureTeam,
  target: number | null,
): InningsState {
  const [first, second] = batting.lineup as [string, string];
  return {
    number,
    batting,
    bowling,
    runs: 0,
    wickets: 0,
    legalBalls: 0,
    extras: { wides: 0, noBalls: 0, byes: 0, legByes: 0 },
    batters: [newBatter(first), newBatter(second)],
    bowlers: [],
    overs: [],
    falls: [],
    partnerships: [newPartnership(1, first, second)],
    striker: first,
    nonStriker: second,
    bowler: null,
    freeHit: false,
    target,
    closed: false,
  };
}

function updateBatters(batters: BatterLine[], d: Delivery): BatterLine[] {
  const facedIt = d.extraType !== 'wide';
  return batters.map((line) => {
    const out = d.wicket?.player === line.name;
    if (line.name !== d.batter && !out) return line;
    const next = { ...line };
    if (line.name === d.batter) {
      next.runs += d.batRuns;
      next.balls += facedIt ? 1 : 0;
      next.fours += d.batRuns === 4 ? 1 : 0;
      next.sixes += d.batRuns === 6 ? 1 : 0;
    }
    if (out && d.wicket) next.dismissal = dismissalText(d.wicket, d.bowler);
    return next;
  });
}

/** Byes and leg byes are the fielding side's fault, not the bowler's. */
const concededBy = (d: Delivery) =>
  d.batRuns + (d.extraType === 'wide' || d.extraType === 'noball' ? d.extras : 0);

function updateBowlers(bowlers: BowlerLine[], d: Delivery, maiden: boolean): BowlerLine[] {
  const known = bowlers.some((b) => b.name === d.bowler);
  const lines = known
    ? bowlers
    : [
        ...bowlers,
        {
          name: d.bowler,
          legalBalls: 0,
          maidens: 0,
          runs: 0,
          wickets: 0,
          dots: 0,
          wides: 0,
          noBalls: 0,
        },
      ];
  const legal = isLegal(d.extraType);
  return lines.map((line) =>
    line.name !== d.bowler
      ? line
      : {
          ...line,
          legalBalls: line.legalBalls + (legal ? 1 : 0),
          maidens: line.maidens + (maiden ? 1 : 0),
          runs: line.runs + concededBy(d),
          wickets: line.wickets + (d.wicket && d.wicket.kind !== 'run out' ? 1 : 0),
          dots: line.dots + (legal && d.batRuns + d.extras === 0 ? 1 : 0),
          wides: line.wides + (d.extraType === 'wide' ? d.extras : 0),
          noBalls: line.noBalls + (d.extraType === 'noball' ? d.extras : 0),
        },
  );
}

function updateExtras(extras: Extras, d: Delivery): Extras {
  switch (d.extraType) {
    case 'wide':
      return { ...extras, wides: extras.wides + d.extras };
    case 'noball':
      return { ...extras, noBalls: extras.noBalls + d.extras };
    case 'bye':
      return { ...extras, byes: extras.byes + d.extras };
    case 'legbye':
      return { ...extras, legByes: extras.legByes + d.extras };
    default:
      return extras;
  }
}

/** Runs the batters actually ran, which decides who faces next. */
function runsRun(d: Delivery): number {
  if (d.extraType === 'wide') return d.extras - 1;
  if (d.extraType === 'bye' || d.extraType === 'legbye') return d.extras;
  return d.batRuns;
}

/** Applies one ball to an innings and returns the new innings. The input is never changed. */
export function applyDelivery(innings: InningsState, d: Delivery): InningsState {
  const legal = isLegal(d.extraType);
  const runs = innings.runs + d.batRuns + d.extras;
  const wickets = innings.wickets + (d.wicket ? 1 : 0);
  const legalBalls = innings.legalBalls + (legal ? 1 : 0);
  const overDone = legal && legalBalls % BALLS_PER_OVER === 0;

  const lastOver = innings.overs.at(-1);
  const isNewOver = lastOver?.over !== d.over;
  const before: OverLine = isNewOver
    ? {
        over: d.over,
        bowler: d.bowler,
        runs: 0,
        conceded: 0,
        wickets: 0,
        balls: [],
        total: { runs: innings.runs, wickets: innings.wickets },
        complete: false,
      }
    : lastOver;
  const over: OverLine = {
    ...before,
    runs: before.runs + d.batRuns + d.extras,
    conceded: before.conceded + concededBy(d),
    wickets: before.wickets + (d.wicket ? 1 : 0),
    balls: [...before.balls, ballMark(d)],
    total: { runs, wickets },
    complete: overDone,
  };

  let batters = updateBatters(innings.batters, d);
  let striker: string | null = d.batter;
  let nonStriker: string | null = d.nonStriker;
  const swapEnds = runsRun(d) % 2 === 1;
  if (swapEnds !== (d.detail.crossed === true)) [striker, nonStriker] = [nonStriker, striker];

  const closed =
    wickets === WICKETS_PER_SIDE ||
    legalBalls === MAX_LEGAL_BALLS ||
    (innings.target !== null && runs >= innings.target);

  const stand = innings.partnerships.at(-1)!;
  const partnerships = [
    ...innings.partnerships.slice(0, -1),
    {
      ...stand,
      runs: stand.runs + d.batRuns + d.extras,
      balls: stand.balls + (d.extraType === 'wide' ? 0 : 1),
    },
  ];

  let falls = innings.falls;
  if (d.wicket) {
    const out = d.wicket.player;
    falls = [...falls, { wicket: wickets, player: out, runs, overs: formatOvers(legalBalls) }];
    // Nobody walks out to bat when the innings is over.
    const incoming = (!closed && innings.batting.lineup[batters.length]) || null;
    if (striker === out) striker = incoming;
    else nonStriker = incoming;
    if (incoming) {
      batters = [...batters, newBatter(incoming)];
      const partner = striker === incoming ? nonStriker : striker;
      partnerships.push(newPartnership(wickets + 1, partner!, incoming));
    }
  }
  if (overDone) [striker, nonStriker] = [nonStriker, striker];

  return {
    ...innings,
    runs,
    wickets,
    legalBalls,
    extras: updateExtras(innings.extras, d),
    batters,
    bowlers: updateBowlers(innings.bowlers, d, overDone && over.conceded === 0),
    overs: [...(isNewOver ? innings.overs : innings.overs.slice(0, -1)), over],
    falls,
    partnerships,
    striker,
    nonStriker,
    bowler: d.bowler,
    // A free hit stays on if the ball that should have used it was a wide.
    freeHit: d.extraType === 'noball' || (innings.freeHit && d.extraType === 'wide'),
    closed,
  };
}

export function startMatch(fixture: Fixture, lastSeq = 0): MatchState {
  const [first, second] = fixture.teams;
  return {
    fixture,
    innings: [startInnings(1, first, second, null)],
    lastSeq,
    result: null,
  };
}

function resultOf(first: InningsState, second: InningsState): MatchResult {
  const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
  if (second.runs > first.runs) {
    const left = WICKETS_PER_SIDE - second.wickets;
    return {
      winner: second.batting.code,
      text: `${second.batting.name} won by ${plural(left, 'wicket')}`,
    };
  }
  if (second.runs === first.runs) return { winner: null, text: 'Match tied' };
  return {
    winner: first.batting.code,
    text: `${first.batting.name} won by ${plural(first.runs - second.runs, 'run')}`,
  };
}

/** Folds one saved ball into the match. Closing the first innings opens the second. */
export function applyBall(state: MatchState, ball: Delivery & { seq: number }): MatchState {
  const innings = [...state.innings];
  const current = innings[ball.innings - 1];
  if (!current || current.closed) return { ...state, lastSeq: ball.seq };

  const updated = applyDelivery(current, ball);
  innings[ball.innings - 1] = updated;

  let result: MatchResult | null = null;
  if (updated.closed && updated.number === 1) {
    innings.push(startInnings(2, updated.bowling, updated.batting, updated.runs + 1));
  } else if (updated.closed) {
    result = resultOf(innings[0]!, updated);
  }
  return { ...state, innings, lastSeq: ball.seq, result };
}

export const replay = (fixture: Fixture, balls: Ball[], lastSeq = 0): MatchState =>
  balls.reduce<MatchState>(applyBall, startMatch(fixture, lastSeq));

export const currentInnings = (state: MatchState): InningsState => state.innings.at(-1)!;

export interface Chase {
  need: number;
  ballsLeft: number;
  requiredRate: number;
}

export function chaseOf(innings: InningsState): Chase | null {
  if (innings.target === null) return null;
  const need = Math.max(0, innings.target - innings.runs);
  const ballsLeft = MAX_LEGAL_BALLS - innings.legalBalls;
  return { need, ballsLeft, requiredRate: runRate(need, ballsLeft) };
}

/** The next over nobody has bowled a ball of yet. This is the one fans can predict. */
export function nextOver(state: MatchState): OverRef | null {
  if (state.result) return null;
  const innings = currentInnings(state);
  const last = innings.overs.at(-1);
  const over = last ? last.over + 1 : 0;
  if (over < OVERS_PER_SIDE) return { innings: innings.number, over };
  return innings.number === 1 ? { innings: 2, over: 0 } : null;
}

/** Overs start when their first ball is bowled, and everything before that point is locked. */
export function hasStarted(state: MatchState, ref: OverRef): boolean {
  const innings = state.innings[ref.innings - 1];
  if (!innings) return false;
  if (innings.closed) return true;
  const last = innings.overs.at(-1);
  return last !== undefined && ref.over <= last.over;
}
