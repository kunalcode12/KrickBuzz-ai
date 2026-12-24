import type { LiveMessage } from '@krikbuzz/shared';

/**
 * In the stadium a ball takes a moment to be bowled and hit, and the score must not tell what
 * happens before that. So the ball, and everything that arrives behind it, waits until it has
 * landed. Without the stadium nothing ever waits.
 */
export class InTheAir {
  private readonly waiting: LiveMessage[] = [];
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor(
    /** Starts showing the message and says for how many milliseconds its outcome is still open. */
    private readonly play: (message: LiveMessage) => number,
    private readonly land: (message: LiveMessage) => void,
  ) {}

  take(message: LiveMessage): void {
    if (this.timer !== undefined) {
      this.waiting.push(message);
      return;
    }
    const wait = this.play(message);
    if (wait <= 0) {
      this.land(message);
      return;
    }
    this.timer = setTimeout(() => {
      this.timer = undefined;
      this.land(message);
      this.next();
    }, wait);
  }

  /** Forgets everything on its way, because the whole match is about to be loaded again. */
  clear(): void {
    clearTimeout(this.timer);
    this.timer = undefined;
    this.waiting.length = 0;
  }

  private next(): void {
    while (this.timer === undefined && this.waiting.length > 0) this.take(this.waiting.shift()!);
  }
}
