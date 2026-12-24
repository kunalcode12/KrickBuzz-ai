import type { EmojiCounts, FanMessage } from '@krikbuzz/shared';
import type { Logger } from '../lib/logger';
import type { MatchFeed } from './match.feed';
import type { MatchStore } from './match.store';

const SEND_EVERY_MS = 1_000;
const SAVE_EVERY_MS = 10_000;

/**
 * Collects what fans throw at the balls. However many tap in the same second, everybody gets one
 * message about it, and the database one write every ten seconds.
 */
export class Crowd {
  private reactions = new Map<number, EmojiCounts>();
  private cheers: [number, number] = [0, 0];
  private readonly unsaved = new Set<number>();
  private sendTimer: NodeJS.Timeout | null = null;
  private saveTimer: NodeJS.Timeout | null = null;

  constructor(
    private readonly feed: MatchFeed,
    private readonly store: MatchStore,
    private readonly log: Logger,
  ) {}

  add(message: Exclude<FanMessage, { type: 'voice' }>): void {
    if (message.type === 'cheer') {
      this.cheers[message.side]++;
    } else {
      const { seq, emoji } = message;
      if (!this.feed.match.ball(seq)) return;
      const counts = this.reactions.get(seq) ?? {};
      this.reactions.set(seq, { ...counts, [emoji]: (counts[emoji] ?? 0) + 1 });
      this.unsaved.add(seq);
    }
    this.sendTimer ??= setTimeout(() => this.send(), SEND_EVERY_MS);
  }

  private send(): void {
    this.sendTimer = null;
    const balls = [...this.reactions].map(([seq, added]) => ({ seq, added }));
    this.feed.announce({ type: 'reactions', balls, cheers: this.cheers });
    this.reactions = new Map();
    this.cheers = [0, 0];
    if (this.unsaved.size > 0) this.saveTimer ??= setTimeout(() => void this.save(), SAVE_EVERY_MS);
  }

  private async save(): Promise<void> {
    this.saveTimer = null;
    const { match } = this.feed;
    const totals = [...this.unsaved].flatMap((seq) => {
      const counts = match.reactions.get(seq);
      return counts ? [[seq, counts] as [number, EmojiCounts]] : [];
    });
    this.unsaved.clear();
    if (totals.length === 0) return;
    // Losing a few seconds of applause is no reason to stop anything.
    await this.store.saveReactions(match.id, totals).catch((error: unknown) => {
      this.log.warn({ err: error }, 'Could not save reactions');
    });
  }

  async close(): Promise<void> {
    if (this.sendTimer) clearTimeout(this.sendTimer);
    if (this.saveTimer) clearTimeout(this.saveTimer);
    await this.save();
  }
}
