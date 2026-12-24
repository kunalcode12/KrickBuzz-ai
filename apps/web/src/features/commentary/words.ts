import type { Ball, VoiceId } from '@krikbuzz/shared';
import type { BallEvent, Milestone } from '@/features/commentators/event';
import { lineFor, type Lines } from '@/features/commentators/lines';

export interface Told {
  text: string;
  /** Written by the AI, and not one of the lines that are ready beforehand. */
  byAi: boolean;
}

/** The ball in the words of whoever the fan listens to. */
export function toldBy(
  voice: VoiceId,
  lines: Lines | undefined,
  ball: Ball,
  milestone: Milestone | null,
): Told {
  const line = lineFor(voice, lines, ball, milestone);
  if (line) return { text: line, byAi: ball.voices?.[voice] !== undefined };
  return { text: ball.commentary, byAi: ball.commentaryBy === 'ai' };
}

/** The one word that fits on a big ball, and the colour that goes with it. */
export const BIG_WORDS: Partial<Record<BallEvent, { word: string; look: string }>> = {
  six: { word: 'Six', look: 'bg-butter' },
  four: { word: 'Four', look: 'bg-ice' },
  fifty: { word: '50', look: 'bg-violet' },
  hundred: { word: '100', look: 'bg-violet' },
  bowled: { word: 'Bowled', look: 'bg-coral' },
  caught: { word: 'Caught', look: 'bg-coral' },
  behind: { word: 'Caught', look: 'bg-coral' },
  lbw: { word: 'LBW', look: 'bg-coral' },
  stumped: { word: 'Stumped', look: 'bg-coral' },
  runOut: { word: 'Run out', look: 'bg-coral' },
  hitWicket: { word: 'Hit wicket', look: 'bg-coral' },
};
