import { currentInnings, surname, type MatchState } from '@krikbuzz/shared';

/** Questions worth asking right now. They change with the match. */
export function suggestionsFor(match: MatchState): string[] {
  const innings = currentInnings(match);
  const isChase = innings.target !== null;
  const lastOut = innings.falls.at(-1);
  const hasBowlers = innings.bowlers.length > 1;
  return [
    'Who is the top scorer?',
    isChase ? 'What is the required run rate?' : 'What is the current run rate?',
    hasBowlers && 'Who has the best bowling figures?',
    innings.overs.length > 1 && 'What happened in the last over?',
    lastOut && `How did ${surname(lastOut.player)} get out?`,
    'How many sixes have been hit?',
    innings.partnerships.length > 1 && 'What is the biggest partnership?',
    isChase && 'Compare both innings',
  ].filter((question): question is string => Boolean(question));
}
