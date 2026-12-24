import type { Fact } from '../ask/facts';
import { normalise, type Names } from '../ask/question';
import almanac from './almanac.json';
import { LAWS } from './laws';

/*
 * What really happened in T20 cricket, for checking what fans claim in the chat. The numbers are
 * counted from the ball-by-ball files that the matches come from. It has nothing to do with the
 * live match, and "Ask the match" never reads it.
 */

type Cup = 'ipl' | 'worldcup';
type Event = Cup | 't20i';
type Measure =
  'runs' | 'wickets' | 'sixes' | 'fours' | 'hundreds' | 'matches' | 'highest' | 'bestBowling';

interface PlayerRecord {
  matches: number;
  runs?: number;
  highest?: string;
  average?: number;
  strikeRate?: number;
  fifties?: number;
  hundreds?: number;
  fours?: number;
  sixes?: number;
  wickets?: number;
  economy?: number;
  best?: string;
}

interface Title {
  winner: string;
  loser: string;
  by: { runs?: number; wickets?: number; tie?: string };
}

interface Almanac {
  upTo: { ipl: string; t20i: string };
  titles: Record<Cup, Record<string, Title>>;
  leaders: Record<Event, Record<Measure, [name: string, value: number | string][]>>;
  players: Record<string, Partial<Record<Event, PlayerRecord>>>;
}

const BOOK = almanac as unknown as Almanac;

/** Everybody the book has a page for. */
export const RECORDED_PLAYERS = Object.keys(BOOK.players);

const NAME: Record<Event, string> = {
  ipl: 'the IPL',
  worldcup: 'T20 World Cups',
  t20i: 'T20 internationals',
};

const EVENTS: [Event, RegExp][] = [
  ['ipl', /\b(ipl|indian premier league)\b/],
  ['worldcup', /\b(world ?cups?|wc|t20wc)\b/],
  ['t20i', /\b(t20is?|internationals?|t20 cricket)\b/],
];

const MEASURES: [Measure, title: string, RegExp][] = [
  ['highest', 'Highest scores', /\b(highest|biggest|best) (individual )?(score|knock|innings)\b/],
  ['bestBowling', 'Best bowling figures', /\bbest (bowling|figures|spell)\b/],
  ['hundreds', 'Most hundreds', /\b(hundreds?|centur(y|ies)|tons?|100s)\b/],
  ['sixes', 'Most sixes', /\b(sixes|six hitter|6s|chh?akk?e)\b/],
  ['fours', 'Most fours', /\b(fours|boundaries|4s|chau?kk?e)\b/],
  ['wickets', 'Most wickets', /\b(wickets?|wicket ?takers?|bowlers?)\b/],
  ['matches', 'Most matches', /\b(matches|games|caps|appearances)\b/],
  ['runs', 'Most runs', /\b(runs?|run ?scorers?|scorers?|batters?|batsm[ae]n)\b/],
];

const COMPARES =
  /\b(most|more|highest|best|top|leading|record|maximum|max|sabse|king|goat|greatest|ever|than|number one|no 1)\b/;
const ABOUT_TITLES =
  /\b(titles?|troph(y|ies)|cups?|champions?|championships?|won|win|wins|winners?|winning|jeet\w*|finals?|lost)\b/;

/** The 50-over World Cup, which the ball-by-ball files used here do not cover. */
const ONE_DAY_CUPS = [
  '1975: West Indies beat Australia by 17 runs',
  '1979: West Indies beat England by 92 runs',
  '1983: India beat West Indies by 43 runs',
  '1987: Australia beat England by 7 runs',
  '1992: Pakistan beat England by 22 runs',
  '1996: Sri Lanka beat Australia by 7 wickets',
  '1999: Australia beat Pakistan by 8 wickets',
  '2003: Australia beat India by 125 runs',
  '2007: Australia beat Sri Lanka by 53 runs',
  '2011: India beat Sri Lanka by 6 wickets',
  '2015: Australia beat New Zealand by 7 wickets',
  '2019: England beat New Zealand on boundaries hit, after a tie and a tied Super Over',
  '2023: Australia beat India by 6 wickets',
];

const dateOf = (iso: string) =>
  new Date(iso).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
const upTo = (event: Event) => dateOf(event === 'ipl' ? BOOK.upTo.ipl : BOOK.upTo.t20i);
const some = (n: number, what: string) => `${n} ${n === 1 ? what : `${what}s`}`;

function marginOf({ by }: Title): string {
  if (by.runs) return `by ${some(by.runs, 'run')}`;
  if (by.wickets) return `by ${some(by.wickets, 'wicket')}`;
  return 'after a tie';
}

function recordOf(player: string, event: Event): Fact[] {
  const r = BOOK.players[player]?.[event];
  if (!r) return [];
  const batting = r.runs !== undefined && [
    `${r.runs} runs`,
    r.average !== undefined && `average ${r.average}`,
    r.strikeRate !== undefined && `strike rate ${r.strikeRate}`,
    `highest score ${r.highest}`,
    `${r.hundreds} hundreds`,
    `${r.fifties} fifties`,
    `${r.fours} fours`,
    `${r.sixes} sixes`,
  ];
  const bowling = r.wickets !== undefined && [
    `${r.wickets} wickets`,
    r.economy !== undefined && `economy ${r.economy}`,
    r.wickets > 0 && `best bowling ${r.best}`,
  ];
  const parts = [some(r.matches, 'match').replace('matchs', 'matches'), batting, bowling];
  const text = parts.flat().filter(Boolean).join(', ');
  return [{ about: [player], text: `${player}'s career in ${NAME[event]}: ${text}.` }];
}

function leadersIn(event: Event, text: string): Fact[] {
  return MEASURES.filter(([, , words]) => words.test(text))
    .slice(0, 2)
    .map(([measure, title]) => {
      const list = BOOK.leaders[event][measure].map(([name, value]) => `${name} ${value}`);
      return { about: [], text: `${title} in ${NAME[event]}: ${list.join(', ')}.` };
    });
}

const finalsIn = (cup: Cup, years: string[]): Fact[] =>
  Object.entries(BOOK.titles[cup])
    .filter(([year]) => years.includes(year))
    .map(([year, t]) => {
      const final = cup === 'ipl' ? `${year} IPL final` : `${year} T20 World Cup final`;
      return { about: [], text: `${final}: ${t.winner} beat ${t.loser} ${marginOf(t)}.` };
    });

function titlesOf(cup: Cup): Fact {
  const wonBy = new Map<string, string[]>();
  for (const [year, { winner }] of Object.entries(BOOK.titles[cup])) {
    wonBy.set(winner, [...(wonBy.get(winner) ?? []), year]);
  }
  const table = [...wonBy]
    .sort((a, b) => b[1].length - a[1].length)
    .map(([team, won]) => `${team} ${won.length} (${won.join(', ')})`);
  const what = cup === 'ipl' ? 'IPL titles' : 'T20 World Cup titles';
  return { about: [], text: `${what} so far: ${table.join(', ')}. Nobody else has won one.` };
}

const oneDayFinals = (lines: string[]): Fact => ({
  about: [],
  text: `50-over World Cup finals: ${lines.join('; ')}.`,
});

/** The finals of the years somebody speaks of come first, and then who has won how often. */
function titles(events: Event[], years: string[]): Fact[] {
  const cups = (['ipl', 'worldcup'] as const).filter((cup) => events.includes(cup));
  const finals = cups.flatMap((cup) => finalsIn(cup, years));
  const tables = cups.map(titlesOf);
  if (!events.includes('worldcup')) return [...finals, ...tables];
  const oneDay = ONE_DAY_CUPS.filter((line) => years.some((year) => line.startsWith(year)));
  if (oneDay.length > 0) return [...finals, oneDayFinals(oneDay), ...tables];
  return [...finals, ...tables, oneDayFinals(ONE_DAY_CUPS)];
}

/** Everything the book and the laws say about a message. Empty when it is about something else. */
export function lookUp(message: string, names: Names): Fact[] {
  const text = normalise(message);
  const players = names.playersIn(message).filter((name) => name in BOOK.players);
  const years = [...text.matchAll(/\b(19|20)\d\d\b/g)].map(([year]) => year);
  const named = EVENTS.filter(([, words]) => words.test(text)).map(([event]) => event);
  const facts: Fact[] = [];

  const events: Event[] = named.length > 0 ? named : ['ipl', 'worldcup', 't20i'];
  if (ABOUT_TITLES.test(text) && (named.length > 0 || years.length > 0)) {
    facts.push(...titles(events, years));
  }
  if (COMPARES.test(text) && (named.length > 0 || players.length > 0)) {
    facts.push(...events.flatMap((event) => leadersIn(event, text)));
  }
  facts.push(...players.slice(0, 4).flatMap((name) => events.flatMap((e) => recordOf(name, e))));
  if (facts.length > 0) {
    const dates = `the IPL up to ${upTo('ipl')}, T20 internationals and T20 World Cups up to ${upTo('t20i')}`;
    facts.unshift({ about: [], text: `The record books cover ${dates}.` });
  }
  return [
    ...facts,
    ...LAWS.filter((law) => law.words.test(text)).map(({ text }) => ({ about: [], text })),
  ];
}
