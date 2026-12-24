import { surname, type Ball, type InningsState, type WicketKind } from '@krikbuzz/shared';
import { inventedNumbers } from '../ai/grounding';

const MAX_LENGTH = 200;

/** Things a commentator might mention on TV that our data knows nothing about. */
const NOT_IN_THE_DATA =
  /\b(crowd|stadium|stands|fans|weather|rain|sun|sunshine|wind|dew|kph|kmph|km\/h|mph|pace of|record|career|debut|birthday|injur\w+|umpire|review|drs|captain|coach|season|tournament|history)\b/i;

const SAYS_OUT =
  /\b(wicket|dismiss\w*|departs?|perish\w*|clean bowled|bowled him|is out|he's out|gone for|walks back|trudges|pavilion|out ho gaya|gaya kaam se)\b/i;

const isBye = ({ extraType }: Ball) => extraType === 'bye' || extraType === 'legbye';

/** Words that claim a result, in English and Hinglish, and the balls they are true for. */
const CLAIMS: [words: RegExp, isTrue: (ball: Ball) => boolean][] = [
  [/\b(six|sixer|maximum|chh?akk?[ae])\b/i, (b) => b.batRuns === 6],
  [/\b(four|boundary|chau?kk?[ae])\b/i, (b) => b.batRuns === 4 || b.extras === 4],
  [/\bsingles?\b|\b(one|1|ek) run\b/i, (b) => b.batRuns === 1 || (isBye(b) && b.extras === 1)],
  [/\b(couple|brace)\b|\bfor (a|the) second\b/i, (b) => b.batRuns === 2 || b.extras === 2],
  [/\bdots?\b|\bno runs?\b|\bkhaali\b/i, (b) => b.runs === 0],
  // A ball can be "short and wide" or "wide of off stump" without being called a wide.
  [/(?<!\band )\bwides?\b(?! (of|outside)\b)/i, (b) => b.extraType === 'wide'],
  [/\bno[- ]?ball\b/i, (b) => b.extraType === 'noball'],
  [/\b(leg[- ]?)?byes?\b/i, isBye],
  // Models love an edge. The instant line says so when there was one.
  [/\b(edg(e|es|ed|ing)|nick(s|ed)?)\b/i, (b) => /\bedged?\b/.test(b.commentary)],
];

const WAYS_OUT: [words: RegExp, kind: WicketKind][] = [
  [/\b(clean bowled|bowled him|castled|timber|cleaned up)\b/i, 'bowled'],
  [/\b(caught|catch|catches)\b/i, 'caught'],
  [/\b(lbw|leg before|plumb)\b/i, 'lbw'],
  [/\bstump(ed|ing)\b/i, 'stumped'],
  [/\brun[- ]?out\b/i, 'run out'],
  [/\bhit[- ]wicket\b/i, 'hit wicket'],
];

/** The parts of a name that stand for one player: "Kock" and "Chahar", but not "de" or "R". */
const partsOf = (name: string) => name.split(/[^\p{L}]+/u).filter((part) => part.length > 2);

/**
 * The data one line of commentary may use. The instant line says it all, so the model only has to
 * retell it. Scores are left out of quiet balls, or every line would end with one.
 */
export function describeForAi(ball: Ball, innings: InningsState) {
  const batter = innings.batters.find((b) => b.name === ball.batter)!;
  const milestone = [100, 50].find((n) => batter.runs >= n && batter.runs - ball.batRuns < n);
  const bigMoment = ball.wicket !== null || ball.batRuns >= 4;
  return {
    seq: ball.seq,
    bowler: surname(ball.bowler),
    batter: surname(ball.batter),
    result: resultText(ball),
    what_happened: ball.commentary,
    ...(bigMoment && {
      batter_score: `${batter.runs} off ${batter.balls}`,
      team_score: `${ball.score.runs}/${ball.score.wickets}`,
    }),
    ...(milestone && { milestone: `${milestone} for ${surname(ball.batter)}` }),
  };
}

function resultText({ wicket, extraType, extras, batRuns }: Ball): string {
  if (wicket) return `WICKET, ${wicket.kind}`;
  switch (extraType) {
    case 'wide':
      return `wide, ${extras}`;
    case 'noball':
      return batRuns > 0 ? `no-ball and ${batRuns} off the bat` : 'no-ball';
    case 'bye':
      return `${extras} bye`;
    case 'legbye':
      return `${extras} leg bye`;
  }
  if (batRuns === 6) return 'SIX';
  if (batRuns === 4) return 'FOUR';
  return batRuns === 0 ? 'dot ball' : `${batRuns} run`;
}

/**
 * Checks a line against the ball it describes. It may not add numbers, name anyone who was not
 * involved, claim a different result, or bring up things we have no data about.
 */
export function isFaithful(line: string, ball: Ball, innings: InningsState): boolean {
  if (line.length === 0 || line.length > MAX_LENGTH || /[{}<>[\]]|https?:/.test(line)) return false;
  if (NOT_IN_THE_DATA.test(line)) return false;

  const { wicket } = ball;
  if (CLAIMS.some(([words, isTrue]) => words.test(line) && !isTrue(ball))) return false;
  if (!wicket && SAYS_OUT.test(line)) return false;
  if (wicket && WAYS_OUT.some(([words, kind]) => words.test(line) && kind !== wicket.kind)) {
    return false;
  }

  const involved = [ball.batter, ball.nonStriker, ball.bowler, wicket?.fielder ?? ''];
  const theirs = new Set(involved.flatMap(partsOf));
  const words = new Set(line.match(/\p{L}+/gu));
  const namesSomebodyElse = [...innings.batting.lineup, ...innings.bowling.lineup]
    .filter((name) => !involved.includes(name))
    .flatMap((name) => partsOf(surname(name)))
    .some((part) => words.has(part) && !theirs.has(part));
  if (namesSomebodyElse) return false;

  return inventedNumbers(line, [JSON.stringify(describeForAi(ball, innings))]).length === 0;
}
