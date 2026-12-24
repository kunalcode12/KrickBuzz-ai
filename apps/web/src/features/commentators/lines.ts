import { surname, SUBSTITUTE, type Ball, type VoiceId } from '@krikbuzz/shared';
import { create } from 'zustand';
import { eventOf, type BallEvent, type Milestone } from './event';

/**
 * What a character may say about each kind of ball. The words in {brackets} are filled in from the
 * ball, so a line never says anything that did not happen.
 */
export type Lines = Record<BallEvent, string[]>;

type Told = Exclude<VoiceId, 'desk'>;

/** Every character is a file of its own, loaded when a fan first picks them. */
const FILES: Record<Told, () => Promise<{ lines: Lines }>> = {
  toofan: () => import('./lines/toofan'),
  professor: () => import('./lines/professor'),
  dadi: () => import('./lines/dadi'),
  babu: () => import('./lines/babu'),
  stumpy: () => import('./lines/stumpy'),
};

const useLoaded = create<Partial<Record<VoiceId, Lines>>>()(() => ({}));
const loading = new Set<VoiceId>();

/** The lines of a character. Undefined for the desk, and until they are loaded. */
export function useLines(voice: VoiceId): Lines | undefined {
  const lines = useLoaded((s) => s[voice]);
  if (!lines && voice !== 'desk') loadLines(voice);
  return lines;
}

export const linesOf = (voice: VoiceId): Lines | undefined => useLoaded.getState()[voice];

export function loadLines(voice: Told): void {
  if (loading.has(voice) || linesOf(voice)) return;
  loading.add(voice);
  FILES[voice]()
    .then(({ lines }) => useLoaded.setState({ [voice]: lines }))
    // Until it works, the desk's own line is shown, which says the same thing.
    .catch(() => {})
    .finally(() => loading.delete(voice));
}

/** The ball in a character's own words. The same ball always gets the same line. */
export function tell(lines: Lines, ball: Ball, milestone: Milestone | null): string {
  const options = lines[eventOf(ball, milestone)];
  const fielder = ball.wicket?.fielder;
  const words: Record<string, string> = {
    batter: surname(ball.batter),
    bowler: surname(ball.bowler),
    out: surname(ball.wicket?.player ?? ball.batter),
    fielder: fielder === SUBSTITUTE ? 'the substitute' : surname(fielder ?? ball.bowler),
    region: ball.detail.region,
    runs: String(milestone?.runs ?? ''),
    balls: String(milestone?.balls ?? ''),
  };
  return options[ball.seq % options.length]!.replace(
    /\{(\w+)\}/g,
    (_, word: string) => words[word]!,
  );
}

/**
 * What the chosen character says about a ball: the line the AI wrote for them if there is one, and
 * one of their own if not. Undefined for the desk, whose line comes with the ball.
 */
export function lineFor(
  voice: VoiceId,
  lines: Lines | undefined,
  ball: Ball,
  milestone: Milestone | null,
): string | undefined {
  return ball.voices?.[voice] ?? (lines && tell(lines, ball, milestone));
}
