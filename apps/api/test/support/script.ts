import {
  applyBall,
  BALLS_PER_OVER,
  currentInnings,
  describeBall,
  isLegal,
  scoreLine,
  startMatch,
  type Ball,
  type Delivery,
  type ExtraType,
  type Fixture,
  type MatchState,
} from '@krikbuzz/shared';
import { JAIPUR, KOCHI } from './clubs';

/** Kochi bat first against Jaipur, who won the toss. */
export const FIXTURE: Fixture = {
  matchId: 'demo',
  number: 1,
  teams: [KOCHI, JAIPUR],
  toss: { wonBy: 'JAC', chose: 'field' },
  venue: 'Harbour Ground, Kochi',
  startedAt: '2026-12-22T14:00:00.000Z',
};

const EXTRAS: Record<string, ExtraType> = { wd: 'wide', nb: 'noball', b: 'bye', lb: 'legbye' };

/**
 * Plays balls written in shorthand: "." dot, "4" runs, "W" bowled, "wd", "nb", "1lb".
 * Each entry is one over: who bowls it, and its balls.
 */
export function play(overs: [bowler: string, balls: string][]) {
  let state: MatchState = startMatch(FIXTURE);
  const balls: Ball[] = [];
  for (const [bowler, script] of overs) {
    for (const code of script.split(' ')) {
      const innings = currentInnings(state);
      const extra = /^(\d?)(wd|nb|b|lb)$/.exec(code);
      const extraType = extra ? EXTRAS[extra[2]!]! : null;
      const delivery: Delivery = {
        fixture: 1,
        innings: innings.number,
        over: Math.floor(innings.legalBalls / BALLS_PER_OVER),
        ball: (innings.legalBalls % BALLS_PER_OVER) + 1,
        batter: innings.striker!,
        nonStriker: innings.nonStriker!,
        bowler,
        batRuns: /^\d$/.test(code) ? Number(code) : 0,
        extras: extra ? Number(extra[1] || 1) : 0,
        extraType,
        wicket: code === 'W' ? { kind: 'bowled', player: innings.striker! } : null,
        detail: { length: 'Full', line: 'on the stumps', shot: 'driven', region: 'cover' },
      };
      const seq = state.lastSeq + 1;
      state = applyBall(state, { ...delivery, seq });
      const after = state.innings[delivery.innings - 1]!;
      balls.push({
        type: 'ball',
        matchId: 'demo',
        seq,
        ...delivery,
        runs: delivery.batRuns + delivery.extras,
        legal: isLegal(extraType),
        score: scoreLine(after),
        commentary: describeBall(delivery, after, seq),
        commentaryBy: 'auto',
        bowledAt: new Date(0).toISOString(),
      });
    }
  }
  return { state, balls };
}

/**
 * Four overs, worked out by hand. Kochi are 33/1:
 * Aarav Menon 10 off 7 (2 fours), Dev Pillai 1 off 3, Rohan Varkey 20 off 15 (1 four, 2 sixes).
 */
export const FOUR_OVERS: [string, string][] = [
  ['Samar Khangarot', '4 . 1 . 1 .'],
  ['Tanmay Vyas', 'W 6 6 . 1 4'],
  ['Samar Khangarot', '. . . . . .'],
  ['Rudra Gehlot', 'wd 1 nb 2 . 4 1 .'],
];

/** Kochi are then bowled out for 33, and Jaipur are 12/0 after one over, chasing 34. */
export const CHASE: [string, string][] = [
  ...FOUR_OVERS,
  ['Lakshya Saini', 'W W W W W W'],
  ['Rudra Gehlot', 'W W W'],
  ['Vivek Warrier', '1 1 6 . . 4'],
];
