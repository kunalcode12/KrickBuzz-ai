import type { Fixture } from '@krikbuzz/shared';
import { classicById, realMatch } from '../classics';
import { battersByRuns, scoreOf } from '../matches/stats';

const ABOUT_THE_REAL_ONE = /\b(real|really|actual|actually|original|originally|asli|irl)\b/;
const ABOUT_A_RESULT = /\b(won|win|winner|jeet\w*|score\w*|result|happen\w*)\b/;

/**
 * The teams are real, so fans ask what really happened. That is stored too, and it is kept apart
 * from the live match: the answer always says which of the two it is about.
 */
export function realStory(text: string, { classic }: Pick<Fixture, 'classic'>): string | null {
  const real = classic && classicById(classic.id);
  if (!real) return null;
  const isFinal = /(?<!semi-)final$/.test(real.title);
  const event = real.competition === 'ipl' ? 'ipl' : 'world cup';
  // "Who won the IPL in 2019?" while that very final is being played again.
  const byYear = isFinal && text.includes(real.date.slice(0, 4)) && text.includes(event);
  if (!ABOUT_THE_REAL_ONE.test(text) && !(byYear && ABOUT_A_RESULT.test(text))) return null;

  const { innings } = realMatch(real).state;
  const [first, second] = innings as [(typeof innings)[number], (typeof innings)[number]];
  const [best] = innings.map((i) => battersByRuns(i)[0]!).sort((a, b) => b.runs - a.runs);
  return [
    `In the real match, the ${real.title}, ${real.result}.`,
    `${first.batting.name} made ${scoreOf(first)} and ${second.batting.name} ${scoreOf(second)}.`,
    `${best!.name} top scored with ${best!.runs} off ${best!.balls} balls.`,
    'This one is being played afresh, so anything can happen.',
  ].join(' ');
}
