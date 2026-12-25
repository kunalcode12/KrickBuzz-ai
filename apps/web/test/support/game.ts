import {
  applyBall,
  currentInnings,
  scoreLine,
  startMatch,
  type Ball,
  type Delivery,
  type Fixture,
  type FixtureTeam,
  type MatchState,
} from '@krikbuzz/shared';

const team = (code: string, city: string): FixtureTeam => ({
  code,
  city,
  name: `${city} Club`,
  colour: 'coral',
  lineup: Array.from({ length: 11 }, (_, i) => `${city} Player${i + 1}`),
  keeper: `${city} Player5`,
});

export const fixture = (number = 1): Fixture => ({
  matchId: 'demo',
  number,
  teams: [team('AAA', 'Agra'), team('BBB', 'Bhopal')],
  toss: { wonBy: 'BBB', chose: 'field' },
  venue: 'Test Ground',
  startedAt: '2026-01-01T00:00:00.000Z',
});

/** A match that is bowled by hand. Tests only say what is special about a ball. */
export class Game {
  state: MatchState;
  readonly balls: Ball[] = [];

  constructor(number = 1, lastSeq = 0) {
    this.state = startMatch(fixture(number), lastSeq);
  }

  bowl(change: Partial<Delivery> = {}): Ball {
    const innings = currentInnings(this.state);
    const over = Math.floor(innings.legalBalls / 6);
    const delivery: Delivery = {
      fixture: this.state.fixture.number,
      innings: innings.number,
      over,
      ball: (innings.legalBalls % 6) + 1,
      batter: innings.striker!,
      nonStriker: innings.nonStriker!,
      bowler: innings.bowling.lineup[10 - (over % 5)]!,
      batRuns: 0,
      extras: 0,
      extraType: null,
      wicket: null,
      detail: { length: 'Full', line: 'on the stumps', shot: 'driven', region: 'cover' },
      ...change,
    };
    const unscored: Omit<Ball, 'score'> = {
      ...delivery,
      type: 'ball',
      matchId: 'demo',
      seq: this.state.lastSeq + 1,
      runs: delivery.batRuns + delivery.extras,
      legal: delivery.extraType !== 'wide' && delivery.extraType !== 'noball',
      commentary: 'A ball.',
      commentaryBy: 'auto',
      bowledAt: '2026-01-01T00:00:00.000Z',
    };
    this.state = applyBall(this.state, unscored);
    const ball: Ball = { ...unscored, score: scoreLine(this.state.innings[delivery.innings - 1]!) };
    this.balls.push(ball);
    return ball;
  }

  /** Bowls the same ball several times. */
  repeat(times: number, change: Partial<Delivery> = {}): Ball[] {
    return Array.from({ length: times }, () => this.bowl(change));
  }

  /** The player on strike is bowled. */
  wicket(): Ball {
    const player = currentInnings(this.state).striker!;
    return this.bowl({ wicket: { kind: 'bowled', player } });
  }
}
