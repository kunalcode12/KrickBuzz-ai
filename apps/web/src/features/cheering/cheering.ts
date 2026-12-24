import type { Emoji, EmojiCounts, LiveMessage } from '@krikbuzz/shared';
import { create } from 'zustand';
import { toast } from '@/components/ui/toast';
import { sendLive } from '@/features/live/current-session';
import { float } from './floating';

/** What this fan has sent and not heard back yet, so that it does not float past them twice. */
const mine: EmojiCounts = {};

const noLine = () => toast('No connection right now. Try again in a moment.');

/** Throws an emoji at a ball. Everybody who is watching sees it within a second. */
export function react(seq: number, emoji: Emoji): void {
  if (!sendLive({ type: 'react', seq, emoji })) {
    noLine();
    return;
  }
  mine[emoji] = (mine[emoji] ?? 0) + 1;
  float(emoji);
}

/** The side this fan cheered for last, which moves the crowd on screen at once. */
export const useMySide = create<{ side: 0 | 1 | null; taps: number }>()(() => ({
  side: null,
  taps: 0,
}));

export function cheer(side: 0 | 1): void {
  if (!sendLive({ type: 'cheer', side })) {
    noLine();
    return;
  }
  useMySide.setState(({ taps }) => ({ side, taps: taps + 1 }));
  float('👏');
}

/** Lets the emoji of all the others float up as well. */
export function showReactions(message: Extract<LiveMessage, { type: 'reactions' }>): void {
  const totals: EmojiCounts = {};
  for (const { added } of message.balls) {
    for (const [emoji, count] of Object.entries(added) as [Emoji, number][]) {
      totals[emoji] = (totals[emoji] ?? 0) + count;
    }
  }
  for (const [emoji, count] of Object.entries(totals) as [Emoji, number][]) {
    const own = Math.min(count, mine[emoji] ?? 0);
    mine[emoji] = (mine[emoji] ?? 0) - own;
    if (count > own) float(emoji, count - own);
  }
}
