import {
  formatOvers,
  strikeRate,
  type AnswerCard,
  type BatterLine,
  type BowlerLine,
  type InningsState,
} from '@krikbuzz/shared';
import { economy, figures, oversText, plural } from '../../matches/stats';
import type { Fact, MatchFacts } from '../facts';
import type { Question } from '../question';

/** What we found for one question, before any AI has seen it. */
export interface Finding {
  /**
   * A complete answer made from the numbers alone. Used when no AI is available or trustworthy.
   * Null when we know whom the question is about, but not what it asks.
   */
  answer: string | null;
  facts: Fact[];
  card?: AnswerCard;
  /** A right answer names every one of these. */
  mustName?: string[];
  /** True when the answer is "that is not something the data can tell". */
  refused?: boolean;
}

/** One kind of question: how to recognise it, and where its answer comes from. */
export interface Topic {
  /** Shown to the fan while the answer is being prepared. */
  step: string;
  matches: (q: Question) => boolean;
  find: (m: MatchFacts, q: Question) => Finding | null;
}

export const says = (pattern: RegExp) => (q: Question) => pattern.test(q.text);

const PLAY =
  /\b(scor\w+|runs?|balls?|face[ds]?|bats?|batt\w+|batsm[ae]n|bowl\w*|play\w*|khel\w*|innings|knock|perform\w*|stats?|figures|numbers|fift\w+|centur\w+|hundreds?|50|100|made|make|got|took|taken?|reach\w*|finish\w*|chas\w+|start\w*|better|best|kitn\w+)\b/;

/** Asks how somebody is doing, so their score is an answer. "How old is he?" does not. */
export const asksHowTheyDid = (q: Question) => q.isGeneral || PLAY.test(q.text);

export const list = (names: string[]) =>
  names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;

export const present = <T>(items: (T | null | undefined | false | '')[]): T[] =>
  items.filter((item): item is T => Boolean(item));

export const bestFirst = <T>(items: T[], value: (item: T) => number) =>
  [...items].sort((a, b) => value(b) - value(a));

/** 0 for "the top scorer", 1 for "the second highest scorer", 2 for the third. */
function rankIn(text: string): number {
  if (/\b(second|2nd|next best)\b(?! (innings|half))/.test(text)) return 1;
  return /\b(third|3rd)\b/.test(text) ? 2 : 0;
}

const RANK_WORDS = ['', 'second ', 'third '];

/** Who holds the place a question asks about. A tie is shared, never hidden. */
export function placeIn<T>(q: Question, ranked: T[], value: (item: T) => number) {
  const rank = Math.min(rankIn(q.text), ranked.length - 1);
  const level = ranked.filter((item) => value(item) === value(ranked[rank]!));
  return { level, place: level.includes(ranked[0]!) ? '' : RANK_WORDS[rank]! };
}

/** With more people level than this, a list of names is no answer any more. */
export const MAX_LEVEL = 4;

/** The innings a question is about: named directly, through a team, or otherwise all of them. */
export function chosen(m: MatchFacts, q: Question, role: 'batting' | 'bowling'): InningsState[] {
  const { innings } = m.state;
  if (q.innings) return innings.filter((i) => i.number === q.innings);
  if (q.teams.length === 1) return innings.filter((i) => i[role].code === q.teams[0]!.code);
  return innings;
}

export const one = (m: MatchFacts, q: Question, role: 'batting' | 'bowling' = 'batting') =>
  chosen(m, q, role).at(-1) ?? null;

interface Count<Line> {
  step: string;
  matches: RegExp;
  lines: (m: MatchFacts, q: Question) => Line[];
  count: (line: Line) => number;
  /** What follows after "Fateh Brar has", such as "bowled the most so far, 4 overs". */
  inWords: (line: Line) => string;
  nobodyYet: string;
  fact: (m: MatchFacts, line: Line) => Fact;
}

/** Who has the most of something that only needs counting. */
export const whoHasMost = <Line extends { name: string }>(what: Count<Line>): Topic => ({
  step: what.step,
  matches: says(what.matches),
  find: (m, q) => {
    const ranked = bestFirst(what.lines(m, q), what.count);
    const [top] = ranked;
    if (!top || what.count(top) === 0) return { answer: what.nobodyYet, facts: [] };
    const level = ranked.filter((line) => what.count(line) === what.count(top)).map((l) => l.name);
    return {
      answer: `${list(level)} ${level.length === 1 ? 'has' : 'have'} ${what.inWords(top)}${level.length === 1 ? '' : ' each'}.`,
      facts: ranked.slice(0, 6).map((line) => what.fact(m, line)),
      mustName: level,
    };
  },
});

export const notYet = (q: Question, role: 'batting' | 'bowling' = 'batting'): Finding => ({
  answer: q.teams[0]
    ? `${q.teams[0].name} have not ${role === 'batting' ? 'batted' : 'bowled'} yet.`
    : 'That innings has not started yet.',
  facts: [],
});

export const allBatters = (innings: InningsState[]) => innings.flatMap((i) => i.batters);
export const allBowlers = (innings: InningsState[]) => innings.flatMap((i) => i.bowlers);

/** For example "53* (56)", as it stands on a scorecard. */
export const batted = (b: BatterLine) => `${b.runs}${b.dismissal ? '' : '*'} (${b.balls})`;

/** The same inside a sentence: "Fateh Brar (53 off 56)". */
export const nameAndScore = (b: BatterLine) => `${b.name} (${b.runs} off ${b.balls})`;

export function battingLine(b: BatterLine): string {
  const boundary = present<string>([
    b.fours > 0 && plural(b.fours, 'four'),
    b.sixes > 0 && plural(b.sixes, 'six', 'sixes'),
  ]);
  return `${plural(b.runs, 'run')} off ${plural(b.balls, 'ball')}${boundary.length > 0 ? `, with ${boundary.join(' and ')}` : ''}`;
}

export const bowlingLine = (b: BowlerLine) =>
  `${figures(b)} from ${oversText(b.legalBalls)} at an economy of ${economy(b)}`;

/** The same for a bowler: "Tanmay Vyas (1/17 from 1 over)". */
export const nameAndFigures = (b: BowlerLine) =>
  `${b.name} (${figures(b)} from ${oversText(b.legalBalls)})`;

export const batterCard = (b: BatterLine): AnswerCard => ({
  kind: 'stats',
  title: b.name,
  items: [
    { label: 'Runs', value: String(b.runs) },
    { label: 'Balls', value: String(b.balls) },
    { label: 'Fours', value: String(b.fours) },
    { label: 'Sixes', value: String(b.sixes) },
    { label: 'Strike rate', value: String(strikeRate(b.runs, b.balls)) },
  ],
});

export const bowlerCard = (b: BowlerLine): AnswerCard => ({
  kind: 'stats',
  title: b.name,
  items: [
    { label: 'Overs', value: formatOvers(b.legalBalls) },
    { label: 'Runs', value: String(b.runs) },
    { label: 'Wickets', value: String(b.wickets) },
    { label: 'Economy', value: String(economy(b)) },
    { label: 'Dots', value: String(b.dots) },
  ],
});
