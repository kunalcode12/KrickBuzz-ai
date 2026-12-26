import type { AnswerCard, InningsState, OverLine } from '@krikbuzz/shared';
import { plural } from '../../matches/stats';
import type { MatchFacts } from '../facts';
import type { Question } from '../question';
import {
  bestFirst,
  chosen,
  list,
  MAX_LEVEL,
  one,
  placeIn,
  present,
  says,
  type Topic,
} from './topic';

const overCard = (innings: InningsState, over: OverLine): AnswerCard => ({
  kind: 'over',
  title: `Over ${over.over + 1}, ${innings.batting.code}`,
  value: plural(over.runs, 'run'),
  balls: over.balls,
});

export const thatBall: Topic = {
  step: 'Finding that ball',
  matches: (q) => q.ball !== null,
  find: (m, q) => {
    const at = (i: InningsState) =>
      m.balls.filter((b) => b.innings === i.number && b.over === q.over && b.ball === q.ball);
    const innings = [...chosen(m, q, 'batting')].reverse().find((i) => at(i).length > 0);
    if (!innings) return { answer: 'That ball has not been bowled in this match.', facts: [] };
    const facts = at(innings).map((ball) => m.ball(ball));
    return { answer: facts.map((f) => f.text).join(' '), facts };
  },
};

export const latestBall: Topic = {
  step: 'Reading the latest ball',
  matches: (q) =>
    /\b(last|latest|previous) (ball|delivery)\b|\bjust happened\b|\bwhat happened\b/.test(q.text) &&
    !/\bso far\b/.test(q.text),
  find: (m) => {
    const ball = m.balls.at(-1);
    if (!ball) return { answer: 'No ball has been bowled in this match yet.', facts: [] };
    const fact = m.ball(ball);
    return { answer: fact.text, facts: [fact, ...m.balls.slice(-6, -1).map((b) => m.ball(b))] };
  },
};

const COUNT_WORDS = ['two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
function countIn(text: string): number {
  const match = /\b(?:last|past|previous|recent) (\w+) overs\b/.exec(text);
  const word = match?.[1] ?? '';
  return Number(word) || COUNT_WORDS.indexOf(word) + 2 || 3;
}

export const recentOvers: Topic = {
  step: 'Adding up those overs',
  matches: says(
    /\b(last|past|previous|recent) (\d{1,2}|two|three|four|five|six|seven|eight|nine|ten|few) overs\b/,
  ),
  find: (m, q) => {
    const innings = one(m, q);
    const fact = innings && m.recentOvers(innings, countIn(q.text));
    if (!fact) return { answer: 'No over has been completed yet.', facts: [] };
    return { answer: fact.text, facts: [fact] };
  },
};

/** The over a question means, and the innings it was bowled in. */
function findOver(m: MatchFacts, q: Question): [InningsState, OverLine] | null {
  const innings = one(m, q);
  if (!innings) return null;
  if (q.over !== null) {
    // Without a named innings, "over 18" can only be in one that has got that far.
    const candidates = q.innings || q.teams.length > 0 ? [innings] : [...m.state.innings].reverse();
    for (const candidate of candidates) {
      const over = candidate.overs[q.over];
      if (over) return [candidate, over];
    }
    return null;
  }
  const wantsCurrent = /\b(this|current) over\b/.test(q.text);
  const over = innings.overs.filter((o) => wantsCurrent || o.complete).at(-1);
  return over ? [innings, over] : null;
}

export const thatOver: Topic = {
  step: 'Looking up that over',
  matches: (q) => q.over !== null || /\b(this|current|last|previous) over\b/.test(q.text),
  find: (m, q) => {
    const found = findOver(m, q);
    if (!found) {
      const which = q.over === null ? 'That over' : `Over ${q.over + 1}`;
      return { answer: `${which} has not been bowled yet.`, facts: [] };
    }
    const [innings, over] = found;
    const marks = over.balls.map((b) => b.label).join(', ');
    const wickets = over.wickets > 0 ? ` and ${plural(over.wickets, 'wicket')}` : '';
    // Said outright, or a model may not see that over 12 is "the last over".
    const isLast = q.over === null && over.complete ? ' That is the last completed over.' : '';
    return {
      answer: `Over ${over.over + 1} of the ${innings.batting.name} innings, bowled by ${over.bowler}, ${over.complete ? 'went for' : 'has gone for'} ${plural(over.runs, 'run')}${wickets}${over.complete ? '' : ' so far'}: ${marks}.${isLast}`,
      facts: [
        m.over(innings, over),
        ...m.balls
          .filter((b) => b.innings === innings.number && b.over === over.over)
          .map((ball) => m.ball(ball)),
      ],
      card: overCard(innings, over),
    };
  },
};

export const phases: Topic = {
  step: 'Splitting the innings into phases',
  matches: says(/\b(power ?play|middle overs|death( overs)?)\b/),
  find: (m, q) => {
    const name = /power/.test(q.text) ? 'powerplay' : /middle/.test(q.text) ? 'middle' : 'death';
    const facts = present(chosen(m, q, 'batting').map((i) => m.phase(i, name)));
    if (facts.length === 0) return { answer: 'The match has not reached that phase yet.', facts };
    return { answer: facts.map((f) => f.text).join(' '), facts };
  },
};

interface PlayedOver {
  innings: InningsState;
  over: OverLine;
}

const completedOvers = (m: MatchFacts, q: Question): PlayedOver[] =>
  chosen(m, q, 'batting').flatMap((innings) =>
    innings.overs.filter((o) => o.complete).map((over) => ({ innings, over })),
  );

const overName = ({ innings, over }: PlayedOver) =>
  `over ${over.over + 1} of the ${innings.batting.name} innings`;

const NO_OVER_YET = { answer: 'No over has been completed yet.', facts: [] };

export const maidens: Topic = {
  step: 'Going through every over',
  matches: says(/\bmaidens?\b/),
  find: (m, q) => {
    const overs = completedOvers(m, q);
    if (overs.length === 0) return NO_OVER_YET;
    const found = overs.filter(({ over }) => over.conceded === 0);
    const each = found.map(
      ({ innings, over }) => `over ${over.over + 1} of innings ${innings.number} by ${over.bowler}`,
    );
    const answer =
      found.length === 0
        ? 'There has not been a maiden over in this match so far.'
        : `There ${found.length === 1 ? 'has been' : 'have been'} ${plural(found.length, 'maiden over')}: ${list(each)}.`;
    return { answer, facts: found.map(({ innings, over }) => m.over(innings, over)) };
  },
};

export const biggestOver: Topic = {
  step: 'Going through every over',
  matches: (q) =>
    /\b(best|most|expensive|biggest|highest|big|productive|cheapest|worst|fewest|quietest|lowest|costliest)\b/.test(
      q.text,
    ) &&
    /\bovers?\b/.test(q.text) &&
    !/\b(bowler|economy|economical|maidens?)\b/.test(q.text),
  find: (m, q) => {
    const overs = completedOvers(m, q);
    if (overs.length === 0) return NO_OVER_YET;
    const wantsCheapest = /\b(cheapest|fewest|quietest|lowest)\b/.test(q.text);
    const ranked = bestFirst(overs, ({ over }) => (wantsCheapest ? -over.runs : over.runs));
    const { level, place } = placeIn(q, ranked, ({ over }) => over.runs);
    const top = level[0]!;
    const kind = `${place}${wantsCheapest ? 'quietest' : 'biggest'}`;
    const runs = plural(top.over.runs, 'run');
    const facts = ranked.slice(0, 5).map(({ innings, over }) => m.over(innings, over));

    if (level.length === 1) {
      return {
        answer: `The ${kind} over so far is ${overName(top)}, bowled by ${top.over.bowler}: ${runs}.`,
        facts,
        card: overCard(top.innings, top.over),
        mustName: [top.over.bowler],
      };
    }
    const together = `The ${kind} overs so far went for ${runs} each`;
    if (level.length > MAX_LEVEL) {
      const latest = overName(level.at(-1)!);
      return {
        answer: `${together}. There have been ${level.length}, the latest being ${latest}.`,
        facts,
      };
    }
    return {
      answer: `${together}: ${list(level.map((o) => `${overName(o)} (${o.over.bowler})`))}.`,
      facts,
      mustName: level.map(({ over }) => over.bowler),
    };
  },
};
