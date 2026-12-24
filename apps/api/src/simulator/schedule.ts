import type { Fixture } from '@krikbuzz/shared';
import { CLASSICS } from '../classics';
import type { Classic } from '../classics/scorebook';
import { choose, type Rng } from './rng';

/** The live match plays the classics one after another, and then starts again with the first. */
export const classicFor = (number: number): Classic => CLASSICS[(number - 1) % CLASSICS.length]!;

/**
 * The next fixture of the live match. The teams and the ground are the real ones, the toss is not,
 * so the same final can go either way round.
 */
export function createFixture(
  matchId: string,
  number: number,
  rng: Rng,
  now = new Date(),
): Fixture {
  const { id, title, date, venue, teams } = classicFor(number);
  const [one, other] = teams;
  const winner = choose(rng, [one, other]);
  const loser = winner === one ? other : one;
  // Sides usually prefer to chase in T20.
  const chose = rng() < 0.6 ? 'field' : 'bat';
  return {
    matchId,
    number,
    teams: chose === 'bat' ? [winner, loser] : [loser, winner],
    toss: { wonBy: winner.code, chose },
    venue,
    startedAt: now.toISOString(),
    classic: { id, title, date, mode: 'again' },
  };
}
