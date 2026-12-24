import { surname, WICKETS_PER_SIDE, type Ball, type WicketKind } from '@krikbuzz/shared';
import { biggestPartnership, howOut, plural } from '../../matches/stats';
import {
  allBatters,
  batterCard,
  battingLine,
  bestFirst,
  chosen,
  list,
  notYet,
  one,
  says,
  type Topic,
} from './topic';

export const partnerships: Topic = {
  step: 'Looking at the partnerships',
  matches: says(/\b(partnerships?|stands?|partners?|together|pair|batting with)\b/),
  find: (m, q) => {
    const innings = one(m, q);
    if (!innings) return notYet(q);
    const biggest = biggestPartnership(innings);
    const wantsFirst = /\b(opening|first wicket)\b/.test(q.text);
    const wantsBiggest =
      !wantsFirst && (/\b(biggest|best|highest|largest|top|most)\b/.test(q.text) || innings.closed);
    const current = innings.partnerships.at(-1)!;
    const wanted = wantsFirst ? innings.partnerships[0]! : wantsBiggest ? biggest : current;
    const { batters, runs, balls } = wanted;
    const names = batters.join(' and ');
    const stand = `${runs} off ${plural(balls, 'ball')}`;
    const answer = wantsFirst
      ? `The opening stand for ${innings.batting.name}${wanted === current && !innings.closed ? ' is' : ' was'} ${stand}, between ${names}.`
      : wantsBiggest
        ? `The biggest stand for ${innings.batting.name} is ${stand}, between ${names}.`
        : `${names} have put on ${stand} so far. The biggest stand of the innings is ${biggest.runs}.`;
    return {
      answer,
      facts: m.partnerships(innings),
      mustName: batters,
      card: {
        kind: 'bars',
        title: `Partnerships, ${innings.batting.code}`,
        value: String(runs),
        items: bestFirst(innings.partnerships, (p) => p.runs)
          .slice(0, 5)
          .map((p) => ({ label: p.batters.map(surname).join(' & '), value: p.runs })),
      },
    };
  },
};

export const lastWicket: Topic = {
  step: 'Looking at the last wicket',
  matches: says(
    /\b(last|latest|recent|previous) (wicket|dismissal|man out|batter out)\b|\bwho (just )?(got|is|was|has gotten) out\b|\bkaun out\b/,
  ),
  find: (m) => {
    const ball = m.balls.findLast((b) => b.wicket);
    if (!ball) return { answer: 'No wicket has fallen yet.', facts: [] };
    const innings = m.state.innings[ball.innings - 1]!;
    const line = innings.batters.find((b) => b.name === ball.wicket!.player)!;
    return {
      answer: `${line.name} was the last to go, ${howOut(line.dismissal!)}, for ${battingLine(line)}. That was in over ${ball.over + 1} of the ${innings.batting.name} innings.`,
      facts: [m.batter(line), m.ball(ball), ...m.falls(innings).slice(-2)],
      mustName: [line.name],
      card: batterCard(line),
    };
  },
};

export const fallOfWickets: Topic = {
  step: 'Listing the wickets',
  matches: says(
    /\bfall of (the )?wickets?\b|\bhow many wickets\b|\b(list|all|which) .*\bwickets\b|\bdismissals\b|\b(who|which (batters?|players?)) (all )?(are|have been) out\b|\bwickets? (have |has |are |is )?(fallen|fell|lost|down|gone|left|in hand|remaining)\b|\bkitne wickets?\b/,
  ),
  find: (m, q) => {
    const taken = /\b(taken|took|take)\b/.test(q.text);
    const role = taken ? 'bowling' : 'batting';
    const innings = one(m, q, role);
    if (!innings) return notYet(q, role);
    const { batting, bowling, wickets, falls, closed } = innings;
    const facts = m.falls(innings);
    const last = falls.at(-1);

    if (taken) {
      const answer = `${bowling.name} have taken ${plural(wickets, 'wicket')} in this match${closed ? '' : ' so far'}.`;
      return { answer, facts };
    }
    if (!last) return { answer: `${batting.name} have not lost a wicket yet.`, facts };
    if (/\b(left|in hand|remaining)\b/.test(q.text)) {
      const left = plural(WICKETS_PER_SIDE - wickets, 'wicket');
      const verb = closed ? 'finished with' : 'have';
      return { answer: `${batting.name} ${verb} ${left} in hand, after losing ${wickets}.`, facts };
    }
    if (/\b(fall|list|all|which|who|dismissals)\b/.test(q.text)) {
      const each = falls.map((f) => `${f.player} at ${f.runs}`);
      const answer = `${batting.name} have lost ${plural(wickets, 'wicket')}: ${list(each)}.`;
      return { answer, facts };
    }
    return {
      answer: `${batting.name} have lost ${plural(wickets, 'wicket')}. The last was ${last.player}, at ${last.runs}, after ${last.overs} overs.`,
      facts,
    };
  },
};

const WAYS_OUT: { kind: WicketKind; words: RegExp; noun: string; nouns: string }[] = [
  { kind: 'run out', words: /\brun ?outs?\b/, noun: 'run-out', nouns: 'run-outs' },
  { kind: 'stumped', words: /\bstump(ed|ings?)\b/, noun: 'stumping', nouns: 'stumpings' },
  { kind: 'lbw', words: /\b(lbws?|leg before)\b/, noun: 'lbw', nouns: 'lbws' },
  { kind: 'caught', words: /\b(caught|catch(es)?)\b/, noun: 'catch', nouns: 'catches' },
];

/** Who took three wickets with three balls in a row. Run-outs do not count for a bowler. */
function hatTricks(balls: Ball[]): string[] {
  const inARow = new Map<string, number>();
  const bowlers = new Set<string>();
  for (const { bowler, wicket } of balls) {
    const count = wicket && wicket.kind !== 'run out' ? (inARow.get(bowler) ?? 0) + 1 : 0;
    if (count === 3) bowlers.add(bowler);
    inARow.set(bowler, count);
  }
  return [...bowlers];
}

export const waysOut: Topic = {
  step: 'Sorting the wickets',
  matches: (q) => /\bhat ?tricks?\b/.test(q.text) || WAYS_OUT.some((w) => w.words.test(q.text)),
  find: (m, q) => {
    if (/\bhat ?tricks?\b/.test(q.text)) {
      const bowlers = hatTricks(m.balls);
      const answer =
        bowlers.length > 0
          ? `${list(bowlers)} ${bowlers.length === 1 ? 'has' : 'have'} taken a hat-trick in this match.`
          : 'There has not been a hat-trick in this match so far.';
      return { answer, facts: [], mustName: bowlers };
    }
    const { kind, noun, nouns } = WAYS_OUT.find((w) => w.words.test(q.text))!;
    const innings = chosen(m, q, 'batting');
    const wickets = m.balls.filter(
      (b) => b.wicket?.kind === kind && innings.some((i) => i.number === b.innings),
    );
    if (wickets.length === 0) {
      return {
        answer: `There has not been ${noun === 'lbw' ? 'an' : 'a'} ${noun} in this match so far.`,
        facts: [],
      };
    }

    const victims = wickets.map((b) => b.wicket!.player);
    const lines = allBatters(innings).filter((b) => victims.includes(b.name));
    const total = `There ${wickets.length === 1 ? 'has been' : 'have been'} ${plural(wickets.length, noun, nouns)} in this match so far`;
    if (kind !== 'caught') {
      const answer = `${total}: ${list(lines.map((b) => `${b.name} (${howOut(b.dismissal!)})`))}.`;
      return { answer, facts: lines.map((b) => m.batter(b)) };
    }

    const catches = new Map<string, number>();
    for (const { wicket } of wickets) {
      const fielder = wicket!.fielder!;
      catches.set(fielder, (catches.get(fielder) ?? 0) + 1);
    }
    const ranked = bestFirst([...catches], ([, n]) => n);
    const most = ranked[0]![1];
    const leaders = ranked.filter(([, n]) => n === most).map(([name]) => name);
    const who =
      most === 1
        ? 'Nobody has taken more than 1.'
        : `${list(leaders)} ${leaders.length === 1 ? 'has' : 'have'} taken the most: ${most}${leaders.length === 1 ? '' : ' each'}.`;
    return {
      answer: `${total}. ${who}`,
      facts: [
        ...ranked.map(([name, n]) => ({
          about: [name],
          text: `${name} has taken ${plural(n, 'catch', 'catches')}.`,
        })),
        ...lines.map((b) => m.batter(b)),
      ],
      mustName: /\b(who|most)\b/.test(q.text) && most > 1 ? leaders : undefined,
    };
  },
};
