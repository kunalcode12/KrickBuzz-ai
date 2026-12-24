import { EMOJI, VOICES, type FanMessage } from '@krikbuzz/shared';
import type { RawData } from 'ws';

const isOneOf = <T>(list: readonly T[], value: unknown): value is T =>
  (list as readonly unknown[]).includes(value);

/** Null for everything we do not know. A strange message is ignored, not answered. */
export function readFanMessage(data: RawData): FanMessage | null {
  let message: Record<string, unknown> | null;
  try {
    message = JSON.parse((data as Buffer).toString()) as Record<string, unknown> | null;
  } catch {
    return null;
  }
  switch (message?.type) {
    case 'react': {
      const { seq, emoji } = message;
      if (!Number.isInteger(seq) || !isOneOf(EMOJI, emoji)) return null;
      return { type: 'react', seq: seq as number, emoji };
    }
    case 'cheer':
      return isOneOf([0, 1] as const, message.side) ? { type: 'cheer', side: message.side } : null;
    case 'voice':
      return isOneOf(VOICES, message.voice) ? { type: 'voice', voice: message.voice } : null;
    default:
      return null;
  }
}
