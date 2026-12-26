import { BALLS_PER_OVER, extrasTotal, surname, type BowlerLine } from '@krikbuzz/shared';
import { dotBalls as dotsIn, economy, figures, oversText, plural } from '../../matches/stats';
import type { MatchFacts } from '../facts';
import type { Question } from '../question';
import {
  allBowlers,
  bestFirst,
  bowlerCard,
  bowlingLine,
  chosen,
  list,
  nameAndFigures,
  notYet,
  placeIn,
  present,
  says,
  whoHasMost,
  type Topic,
} from './topic';

export const bestBowler: Topic = {
  step: 'Comparing the bowlers',
  matches: says(
    /\b(best|top|leading|most|highest|sabse)\b.*\b(bowl\w*|wickets?)\b|\bbowl\w* (the )?best\b|\bwicket taker\b|\bwho (has )?(taken|took) .*wickets?\b/,
  ),
  find: (m, q) => {
    // The most wickets is a plain count. The best bowler has also given away the fewest runs.
    const counting = /\bwickets?\b/.test(q.text) && !/\bbest\b/.test(q.text);
    const figure = (b: BowlerLine) => b.wickets * 1000 - b.runs;
    const ranked = bestFirst(allBowlers(chosen(m, q, 'bowling')), figure);
    const facts = ranked.slice(0, 6).map((b) => m.bowler(b));
    const { level, place } = placeIn(q, ranked, counting ? (b) => b.wickets : figure);
    const [top] = level;
    if (!top || top.wickets === 0) {
      const nobodyYet = !ranked[0] || ranked[0].wickets === 0;
      return { answer: `Nobody${nobodyYet ? ' has' : ' else has'} taken a wicket yet.`, facts };
    }
    const alone = level.length === 1;
    const did = counting
      ? `taken the ${place}most wickets so far`
      : `been the ${place}best ${alone ? 'bowler' : 'bowlers'} so far`;
    return {
      answer: alone
        ? `${top.name} has ${did} with ${bowlingLine(top)}.`
        : `${list(level.map(nameAndFigures))} have ${did}${counting ? `, ${top.wickets} each` : ''}.`,
      facts,
      mustName: level.map((b) => b.name),
      card: {
        kind: 'bars',
        title: 'Most wickets',
        value: figures(ranked[0]!),
        items: ranked
          .filter((b) => b.wickets > 0)
          .slice(0, 5)
          .map((b) => ({ label: surname(b.name), value: b.wickets })),
      },
    };
  },
};

const amongBowlers = {
  step: 'Comparing the bowlers',
  lines: (m: MatchFacts, q: Question) => allBowlers(chosen(m, q, 'bowling')),
  fact: (m: MatchFacts, line: BowlerLine) => m.bowler(line),
};

export const mostOvers = whoHasMost({
  ...amongBowlers,
  matches: /\bmost overs\b|\bbowled the most\b(?!.*\b(dot|wide|maiden|no ?ball|extra|run)s?\b)/,
  count: (b) => b.legalBalls,
  inWords: (b) => `bowled the most so far, ${oversText(b.legalBalls)}`,
  nobodyYet: 'Nobody has bowled a legal ball yet.',
});

export const mostConceded = whoHasMost({
  ...amongBowlers,
  matches:
    /\b(conced\w*|gave|given|giving|(gone|went|hit) for|leak\w*)\b.*\bmost runs\b|\bmost runs (conceded|given)\b|\bmost runs? .*\bdiy[ae]\b/,
  count: (b) => b.runs,
  inWords: (b) => `given away the most runs so far, ${b.runs}`,
  nobodyYet: 'Nobody has given away a run yet.',
});

export const economical: Topic = {
  step: 'Comparing the bowlers',
  matches: says(
    /\b(econom\w*|expensive|tightest|costl\w+|worst bowler)\b|\b(conced\w*|gave|given|giving)\b.*\b(fewest|least) runs\b|\b(fewest|least) runs (conceded|given)\b|\b(fewest|least) runs? .*\bdiy[ae]\b/,
  ),
  find: (m, q) => {
    const enough = allBowlers(chosen(m, q, 'bowling')).filter(
      (b) => b.legalBalls >= BALLS_PER_OVER,
    );
    if (enough.length === 0) return { answer: 'No bowler has finished an over yet.', facts: [] };
    const wantsExpensive = /\b(expensive|costl\w+|worst)\b/.test(q.text);
    const ranked = bestFirst(enough, (b) => (wantsExpensive ? economy(b) : -economy(b)));
    const { level, place } = placeIn(q, ranked, economy);
    const top = level[0]!;
    const most = `the ${place}most ${wantsExpensive ? 'expensive' : 'economical'}`;
    return {
      answer:
        level.length === 1
          ? `${top.name} is ${most} bowler so far, going at ${economy(top)} an over (${figures(top)} from ${oversText(top.legalBalls)}).`
          : `${list(level.map(nameAndFigures))} are ${most} bowlers so far, each going at ${economy(top)} an over.`,
      facts: ranked.slice(0, 5).map((b) => m.bowler(b)),
      mustName: level.map((b) => b.name),
      card: level.length === 1 ? bowlerCard(top) : undefined,
    };
  },
};

export const extras: Topic = {
  step: 'Counting extras',
  matches: says(/\b(extras?|wides?|no balls?|noballs?|byes?|leg ?byes?)\b/),
  find: (m, q) => {
    const wantsBowler = /\b(who|which bowler|most)\b/.test(q.text);
    if (wantsBowler && /\b(wides?|no ?balls?)\b/.test(q.text)) {
      const noBalls = /\bno ?balls?\b/.test(q.text);
      const count = (b: BowlerLine) => (noBalls ? b.noBalls : b.wides);
      const ranked = bestFirst(allBowlers(chosen(m, q, 'bowling')), count);
      const most = ranked[0] ? count(ranked[0]) : 0;
      const kind = noBalls ? 'no-ball' : 'wide';
      if (most === 0) return { answer: `Nobody has bowled a ${kind} so far.`, facts: [] };
      const level = ranked.filter((b) => count(b) === most).map((b) => b.name);
      return {
        answer: `${list(level)} ${level.length === 1 ? 'has' : 'have'} bowled the most ${kind}s so far: ${most}${level.length === 1 ? '' : ' each'}.`,
        facts: ranked.slice(0, 6).map((b) => m.bowler(b)),
        mustName: level,
      };
    }
    const innings = chosen(m, q, 'batting');
    if (innings.length === 0) return notYet(q);
    const facts = innings.map((i) => m.extras(i));
    const total = innings.reduce((sum, i) => sum + extrasTotal(i.extras), 0);
    const inAll = innings.length > 1 && `That makes ${plural(total, 'extra')} in the match.`;
    return { answer: present([...facts.map((f) => f.text), inAll]).join(' '), facts };
  },
};

export const dotBalls: Topic = {
  step: 'Counting dot balls',
  matches: says(/\bdot(s| balls?)\b/),
  find: (m, q) => {
    const innings = chosen(m, q, 'batting');
    const facts = innings.map((i) => m.dots(i));
    if (facts.length === 0) return notYet(q);
    const ranked = bestFirst(allBowlers(innings), (b) => b.dots);
    const { level } = placeIn(q, ranked, (b) => b.dots);
    const most = level[0]?.dots ?? 0;
    const total = innings.reduce((sum, i) => sum + dotsIn(i), 0);
    return {
      answer: present<string>([
        ...facts.map((f) => f.text),
        innings.length > 1 && `That makes ${total} in the match.`,
        most > 0 &&
          `${list(level.map((b) => b.name))} ${level.length === 1 ? 'has' : 'have'} bowled the most: ${most}${level.length === 1 ? '' : ' each'}.`,
      ]).join(' '),
      facts: [...facts, ...ranked.slice(0, 5).map((b) => m.bowler(b))],
    };
  },
};
