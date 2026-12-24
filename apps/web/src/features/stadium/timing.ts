/** From one ball to the next, when the stadium's clock goes neither fast nor slow. */
export const SECONDS_BETWEEN = 3;
/** The live match bowls every 2.5 seconds, so its clock has to be a little fast. */
export const LIVE_PACE = SECONDS_BETWEEN / 2.5;

/** The bowler starts running this long before the next ball is expected. */
const RUN_UP = 0.92;

/** Knows how long ago the last ball came in, and when the bowler has to run for the next one. */
export class Timing {
  /** Seconds since the last ball. */
  time = Infinity;
  /** Seconds until the next one, as far as anybody can tell. */
  private nextIn = Infinity;
  private pace = 1;

  /** The next ball has arrived. */
  start(): void {
    this.time = 0;
  }

  /** `pace` is how fast time goes by. Infinity stops the run-up. */
  expect(seconds: number, pace: number): void {
    this.nextIn = seconds;
    this.pace = pace;
  }

  reset(): void {
    this.time = Infinity;
    this.nextIn = Infinity;
  }

  move(seconds: number): void {
    this.time += seconds * this.pace;
    this.nextIn = Math.max(0, this.nextIn - seconds * this.pace);
  }

  /** How far the bowler is into the run-up, from 0 to 1. */
  get runUp(): number {
    return Math.min(1, Math.max(0, 1 - this.nextIn / RUN_UP));
  }
}
