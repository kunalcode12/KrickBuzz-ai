import { LruCache } from '../lib/lru';
import { isObviousAbuse } from './blocklist';

export interface Judge {
  isAbusive(text: string): Promise<boolean | null>;
}

/** The blocklist answers first, for free. Everything it lets through goes to the AI. */
export class Moderator {
  /** Fans send "SIX!!!" a lot. No need to ask twice. */
  private readonly verdicts = new LruCache<string, boolean>(1000);

  constructor(private readonly judge: Judge) {}

  async allows(text: string): Promise<boolean> {
    if (isObviousAbuse(text)) return false;
    const key = text.toLowerCase().replace(/\s+/g, ' ');
    const known = this.verdicts.get(key);
    if (known !== undefined) return known;

    const abusive = await this.judge.isAbusive(text);
    // With no AI to ask, the blocklist's verdict stands and the chat keeps working.
    if (abusive === null) return true;
    this.verdicts.set(key, !abusive);
    return !abusive;
  }
}
