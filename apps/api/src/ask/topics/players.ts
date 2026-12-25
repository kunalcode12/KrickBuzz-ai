import { strikeRate, surname, type BowlerLine } from '@krikbuzz/shared';
import { battersByRuns, boundaries, howOut, oversText, plural } from '../../matches/stats';
import type { MatchFacts } from '../facts';
import type { Question } from '../question';
import {
  allBatters,
  allBowlers,
  asksHowTheyDid,
  batted,
  batterCard,
  battingLine,
  bestFirst,
  bowlerCard,
  bowlingLine,
  chosen,
  list,
  MAX_LEVEL,
  nameAndScore,
  notYet,
  placeIn,
  present,
  says,
  whoHasMost,
  type Finding,
  type Topic,
} from './topic';

/** "Has he got anyone out?" is about his bowling, "how did he get out?" is not. */
const TOOK_SOMEONE = /\b(any|some)(one|body) out\b/;
const LOST_HIS_WICKET =
  /\b(out|dismiss\w*|caught|(who|which bowler) (got|took|bowled)|los[et] (his|her|their) wicket|wicket (fall|fell))\b/;

const WHICH_SIDE = /\b(which|what|his|her|kis|kaun ?si) (team|side|club)\b|\bplay(s|ing)? for\b/;

/** What else a bowler can be asked about, besides runs and wickets. */
const COUNTED: [words: RegExp, inWords: (b: BowlerLine) => string][] = [
  [/\bdots?\b/, (b) => plural(b.dots, 'dot ball')],
  [/\bmaidens?\b/, (b) => plural(b.maidens, 'maiden')],
  [/\bwides?\b/, (b) => plural(b.wides, 'wide')],
  [/\bno ?balls?\b/, (b) => plural(b.noBalls, 'no-ball')],
];

function describePlayer(m: MatchFacts, q: Question, name: string): Finding {
  const facts = m.player(name);
  const bat = allBatters(m.state.innings).find((b) => b.name === name);
  const bowl = allBowlers(m.state.innings).find((b) => b.name === name);
  const mustName = [name];

  if (bat && LOST_HIS_WICKET.test(q.text) && !TOOK_SOMEONE.test(q.text)) {
    const answer = bat.dismissal
      ? `${name} was ${howOut(bat.dismissal)}, for ${battingLine(bat)}. ${m.scoreWhenOut(name)}`
      : `${name} is not out, on ${battingLine(bat)}.`;
    return { answer, facts, card: batterCard(bat), mustName };
  }
  if (WHICH_SIDE.test(q.text)) return { answer: facts[0]!.text, facts, mustName };
  const counted = COUNTED.find(([words]) => words.test(q.text));
  if (
    counted ||
    /\b(bowl\w*|wickets?|econom\w*|figures|spell|expensive|costly|conced\w*|gave|giv\w+ away)\b/.test(
      q.text,
    ) ||
    TOOK_SOMEONE.test(q.text)
  ) {
    if (!bowl) return { answer: `${name} has not bowled in this match so far.`, facts, mustName };
    const answer = counted
      ? `${name} has bowled ${counted[1](bowl)} in ${oversText(bowl.legalBalls)}.`
      : `${name} has ${bowlingLine(bowl)}.`;
    return { answer, facts, card: bowlerCard(bowl), mustName };
  }
  if (bat && /\b(fours?|six(es|ers?)?|boundar\w+|chakk\w+|chauk\w+)\b/.test(q.text)) {
    const hit = `${plural(bat.fours, 'four')} and ${plural(bat.sixes, 'six', 'sixes')}`;
    const answer = `${name} has hit ${hit}, in ${plural(bat.runs, 'run')} off ${plural(bat.balls, 'ball')}.`;
    return { answer, facts, card: batterCard(bat), mustName };
  }
  if (bat && /\bstrike rate\b/.test(q.text)) {
    const answer = `${name} is striking at ${strikeRate(bat.runs, bat.balls)}: ${battingLine(bat)}.`;
    return { answer, facts, card: batterCard(bat), mustName };
  }
  if (!asksHowTheyDid(q)) return { answer: null, facts, mustName };
  if (!bat && !bowl) {
    return { answer: `${name} has not batted or bowled in this match so far.`, facts, mustName };
  }
  const parts = present<string>([
    bat &&
      `${name} ${bat.dismissal ? 'made' : 'has'} ${battingLine(bat)}${bat.dismissal ? `, and was ${howOut(bat.dismissal)}` : ', not out'}.`,
    bowl && `${bat ? 'With the ball:' : `${name} has`} ${bowlingLine(bowl)}.`,
  ]);
  return {
    answer: parts.join(' '),
    facts,
    card: bat ? batterCard(bat) : bowlerCard(bowl!),
    mustName,
  };
}

export const onePlayer: Topic = {
  step: 'Opening the scorecard',
  matches: (q) => q.players.length === 1,
  find: (m, q) => describePlayer(m, q, q.players[0]!),
};

export const twoPlayers: Topic = {
  step: 'Comparing the two players',
  matches: (q) => q.players.length >= 2 && !/\b(partnership|stand|together)\b/.test(q.text),
  find: (m, q) => {
    const [a, b] = q.players as [string, string];
    const duel = m.matchup(a, b) ?? m.matchup(b, a);
    if (duel && asksHowTheyDid(q)) {
      return {
        answer: duel.text,
        facts: [duel, ...m.player(a), ...m.player(b)],
        mustName: [a, b],
      };
    }
    const [first, second] = [describePlayer(m, q, a), describePlayer(m, q, b)];
    return {
      answer: first.answer && second.answer && `${first.answer} ${second.answer}`,
      facts: [...first.facts, ...second.facts],
      mustName: [a, b],
    };
  },
};

export const topScorer: Topic = {
  step: 'Ranking the batters',
  matches: (q) =>
    /\b(top|highest|leading|best|most|maximum|sabse)\b/.test(q.text) &&
    /\b(scor\w*|runs?|batters?|batsm[ae]n|batting|batted|innings)\b/.test(q.text) &&
    !/\b(extras|wickets?|bowl\w*)\b/.test(q.text),
  find: (m, q) => {
    const innings = chosen(m, q, 'batting');
    if (innings.length === 0) return notYet(q);
    const ranked = innings
      .flatMap(battersByRuns)
      .sort((a, b) => b.runs - a.runs || a.balls - b.balls);
    const { level, place } = placeIn(q, ranked, (b) => b.runs);
    const top = level[0]!;
    if (top.runs === 0) {
      return { answer: 'Nobody has scored a run yet.', facts: ranked.map((b) => m.batter(b)) };
    }
    const title = place ? `${place}highest scorer` : 'top scorer';
    const isOver = m.inningsOf(top.name, 'batting')!.closed;
    const notOut = isOver ? ', not out' : ', and is still in';
    const answer =
      level.length > 1
        ? `${list(level.map((b) => b.name))} are level as ${title}s with ${plural(top.runs, 'run')} each.`
        : `${top.name} is the ${title} with ${battingLine(top)}${top.dismissal ? '' : notOut}.`;
    return {
      answer,
      facts: ranked.slice(0, 6).map((b) => m.batter(b)),
      mustName: level.map((b) => b.name),
      card: {
        kind: 'bars',
        title: 'Top scorers',
        value: batted(ranked[0]!),
        items: ranked.slice(0, 5).map((b) => ({ label: surname(b.name), value: b.runs })),
      },
    };
  },
};

export const mostBallsFaced = whoHasMost({
  step: 'Comparing the batters',
  matches: /\bmost balls\b|\bfaced the most\b(?!.*\bdots?\b)/,
  lines: (m, q) => allBatters(chosen(m, q, 'batting')),
  count: (b) => b.balls,
  inWords: (b) => `faced the most balls so far, ${b.balls}`,
  nobodyYet: 'Nobody has faced a ball yet.',
  fact: (m, line) => m.batter(line),
});

export const fastestScorer: Topic = {
  step: 'Comparing strike rates',
  matches: says(
    /\bstrike rates?\b|\b(fastest|quickest|slowest) (scorer|scoring|batters?|batsm[ae]n|innings)\b/,
  ),
  find: (m, q) => {
    const settled = allBatters(chosen(m, q, 'batting')).filter((b) => b.balls >= 10);
    if (settled.length === 0) return { answer: 'Nobody has faced 10 balls yet.', facts: [] };
    const slowest = /\b(slowest|worst|lowest)\b/.test(q.text);
    const rate = (b: (typeof settled)[number]) => strikeRate(b.runs, b.balls);
    const ranked = bestFirst(settled, (b) => (slowest ? -rate(b) : rate(b)));
    const { level, place } = placeIn(q, ranked, rate);
    const top = level[0]!;
    const strike = `the ${place}${slowest ? 'lowest' : 'best'} strike rate: ${rate(top)}`;
    return {
      answer: `Of those who have faced 10 balls or more, ${level.length === 1 ? `${top.name} has ${strike}, from ${battingLine(top)}` : `${list(level.map(nameAndScore))} have ${strike}`}.`,
      facts: ranked.slice(0, 5).map((b) => m.batter(b)),
      mustName: level.map((b) => b.name),
      card: level.length === 1 ? batterCard(top) : undefined,
    };
  },
};

export const milestones: Topic = {
  step: 'Checking milestones',
  matches: says(/\b(fift(y|ies)|half centur\w+|centur\w+|hundreds?|50s|100s|milestones?)\b/),
  find: (m, q) => {
    const mark = /\b(centur\w+|hundreds?|100s)\b/.test(q.text) && !/half/.test(q.text) ? 100 : 50;
    const batters = allBatters(chosen(m, q, 'batting'));
    const reached = batters.filter((b) => b.runs >= mark);
    const word = mark === 100 ? 'a hundred' : 'a fifty';
    const answer =
      reached.length > 0
        ? `${list(reached.map(nameAndScore))} ${reached.length === 1 ? 'has' : 'have'} reached ${word}.`
        : `Nobody has reached ${word} in this match so far.`;
    const best = bestFirst(batters, (b) => b.runs).slice(0, 4);
    return { answer, facts: best.map((b) => m.batter(b)), mustName: reached.map((b) => b.name) };
  },
};

export const ducks: Topic = {
  step: 'Looking for ducks',
  matches: says(/\b(golden )?ducks?\b/),
  find: (m, q) => {
    const out = allBatters(chosen(m, q, 'batting')).filter((b) => b.runs === 0 && b.dismissal);
    const answer =
      out.length > 0
        ? `${list(out.map(nameAndScore))} ${out.length === 1 ? 'was' : 'were'} out for a duck.`
        : 'Nobody has been out for a duck in this match so far.';
    return { answer, facts: out.map((b) => m.batter(b)), mustName: out.map((b) => b.name) };
  },
};

export const openers: Topic = {
  step: 'Going back to the first over',
  matches: says(/\b(open(ed|ers?)?|opening (batters?|batsm[ae]n|bowlers?|pair))\b/),
  find: (m, q) => {
    if (/\bbowl\w*\b/.test(q.text)) {
      const innings = chosen(m, q, 'bowling').filter((i) => i.overs.length > 0);
      const names = innings.map((i) => [...new Set(i.overs.slice(0, 2).map((o) => o.bowler))]);
      const answer = innings
        .map((i, n) => `${list(names[n]!)} opened the bowling for ${i.bowling.name}.`)
        .join(' ');
      if (!answer) return { answer: 'Nobody has bowled a ball yet.', facts: [] };
      const bowlers = allBowlers(innings).filter((b) => names.flat().includes(b.name));
      return { answer, facts: bowlers.map((b) => m.bowler(b)), mustName: names.flat() };
    }
    const innings = chosen(m, q, 'batting');
    if (innings.length === 0) return notYet(q);
    const pairs = innings.map((i) => i.batters.slice(0, 2));
    return {
      answer: innings
        .map((i, n) => `${list(pairs[n]!.map(nameAndScore))} opened for ${i.batting.name}.`)
        .join(' '),
      facts: pairs.flat().map((b) => m.batter(b)),
      mustName: pairs.flat().map((b) => b.name),
    };
  },
};

function whoLeads(leaders: string[], place: string, count: number): string {
  if (leaders.length > MAX_LEVEL) return `${leaders.length} batters are level on ${count} each.`;
  if (leaders.length > 1) {
    return `${list(leaders)} ${place ? `are ${place}` : 'lead '}with ${count} each.`;
  }
  return `${leaders[0]} ${place ? `is ${place}` : 'leads '}with ${count}.`;
}

export const boundaryCount: Topic = {
  step: 'Counting boundaries',
  matches: says(
    /\b(fours|sixes|sixers?|boundar\w+|chakk\w+|chauk\w+)\b|\b(many|hit an?|hit any) (four|six)\b/,
  ),
  find: (m, q) => {
    const innings = chosen(m, q, 'batting');
    if (innings.length === 0) return notYet(q);
    const saysFours = /\b(fours?|chauk\w+)\b/.test(q.text);
    const saysSixes = /\b(six(es|ers?)?|chakk\w+)\b/.test(q.text);
    // "How many boundaries?" means both.
    const fours = saysFours || !saysSixes;
    const sixes = saysSixes || !saysFours;

    const inWords = (hit: { fours: number; sixes: number }) =>
      present<string>([
        fours && plural(hit.fours, 'four'),
        sixes && plural(hit.sixes, 'six', 'sixes'),
      ]).join(' and ');
    const count = (b: { fours: number; sixes: number }) =>
      (fours ? b.fours : 0) + (sixes ? b.sixes : 0);

    const ranked = bestFirst(allBatters(innings), count).filter((b) => count(b) > 0);
    const { level, place } = placeIn(q, ranked, count);
    const leaders = level.map((b) => b.name);
    const most = level[0] ? count(level[0]) : 0;
    const hits = innings.map(boundaries);
    const totals = innings.map((i, n) => `${i.batting.name} have hit ${inWords(hits[n]!)}`);
    const inAll = hits.reduce((a, b) => ({ fours: a.fours + b.fours, sixes: a.sixes + b.sixes }));
    const wantsLeader = /\b(who|most|which (player|batter))\b/.test(q.text);
    const kinds = present<4 | 6>([fours && 4, sixes && 6]);
    return {
      answer: present<string>([
        `${totals.join(', and ')}.`,
        innings.length > 1 && `That makes ${inWords(inAll)} in the match.`,
        leaders.length > 0 && whoLeads(leaders, place, most),
      ]).join(' '),
      facts: [
        ...innings.map((i) => m.boundaries(i)),
        ...ranked.slice(0, 5).map((b) => m.batter(b)),
        ...innings.flatMap((i) => kinds.flatMap((runs) => m.boundaryList(i, runs))),
      ],
      mustName: wantsLeader && leaders.length <= MAX_LEVEL ? leaders : undefined,
      card: ranked[0] && {
        kind: 'bars',
        title: fours && sixes ? 'Most boundaries' : fours ? 'Most fours' : 'Most sixes',
        value: String(count(ranked[0])),
        items: ranked.slice(0, 5).map((b) => ({ label: surname(b.name), value: count(b) })),
      },
    };
  },
};

export const firstOrLastBoundary: Topic = {
  step: 'Finding that shot',
  matches: says(
    /\b(first|last|latest|recent) (four|six|boundary)\b(?! (overs?|balls?|wickets?|runs?))/,
  ),
  find: (m, q) => {
    const runs = /\bsix\b/.test(q.text) ? [6] : /\bfour\b/.test(q.text) ? [4] : [4, 6];
    const wanted = chosen(m, q, 'batting').map((i) => i.number);
    const hits = m.balls.filter((b) => runs.includes(b.batRuns) && wanted.includes(b.innings));
    const first = /\bfirst\b/.test(q.text);
    const ball = first ? hits[0] : hits.at(-1);
    if (!ball) return { answer: 'There has not been one in this match so far.', facts: [] };
    const { batting } = m.state.innings[ball.innings - 1]!;
    return {
      answer: `${ball.batter} hit the ${first ? 'first' : 'last'} ${ball.batRuns === 6 ? 'six' : 'four'}, off ${ball.bowler}, in over ${ball.over + 1} of the ${batting.name} innings.`,
      facts: [m.ball(ball)],
      mustName: [ball.batter],
    };
  },
};
