import type { Fixture } from '@krikbuzz/shared';
import { choose, type Rng } from './rng';
import { CLUBS, toFixtureTeam, type Club } from './teams';

const HALF = CLUBS.length / 2;
const ROUNDS = CLUBS.length - 1;

/**
 * A round robin by the circle method: one club stays put while the others rotate around it. Clubs
 * in the same round are all different, so nobody plays two games in a row.
 */
export function clubsFor(number: number): [home: Club, away: Club] {
  const index = (number - 1) % (ROUNDS * HALF);
  const round = Math.floor(index / HALF);
  const slot = index % HALF;
  const [anchor, ...circle] = CLUBS as [Club, ...Club[]];
  const at = (i: number) => circle[(i + round) % ROUNDS]!;
  const first = slot === 0 ? anchor : at(slot - 1);
  const second = at(ROUNDS - 1 - slot);
  return number % 2 === 0 ? [second, first] : [first, second];
}

export function createFixture(
  matchId: string,
  number: number,
  rng: Rng,
  now = new Date(),
): Fixture {
  const [home, away] = clubsFor(number);
  const winner = choose(rng, [home, away]);
  const loser = winner === home ? away : home;
  // Sides usually prefer to chase in T20.
  const chose = rng() < 0.6 ? 'field' : 'bat';
  const [battingFirst, battingSecond] = chose === 'bat' ? [winner, loser] : [loser, winner];
  return {
    matchId,
    number,
    teams: [toFixtureTeam(battingFirst), toFixtureTeam(battingSecond)],
    toss: { wonBy: winner.code, chose },
    venue: home.ground,
    startedAt: now.toISOString(),
  };
}
