import {
  applyBall,
  startMatch,
  type Ball,
  type ClassicMode,
  type Fixture,
  type MatchState,
} from '@krikbuzz/shared';
import { toBall } from '../simulator/ball';
import { nextDelivery } from '../simulator/engine';
import type { Rng } from '../simulator/rng';
import { ballsBowled, deliveriesOf, type Classic } from './scorebook';

const SECONDS_PER_BALL = 40;

export interface PlayedMatch {
  fixture: Fixture;
  state: MatchState;
  balls: Ball[];
}

/** A match for one fan. It keeps the real toss, so it begins like the real one. */
function fixtureOf(classic: Classic, mode: ClassicMode): Fixture {
  const { id, title, date, teams, toss, venue } = classic;
  return {
    matchId: id,
    number: 1,
    teams,
    toss,
    venue,
    startedAt: `${date}T14:00:00.000Z`,
    classic: { id, title, date, mode },
  };
}

/**
 * Plays a whole match at once, which takes a few milliseconds. A replay follows the scorebook, and
 * otherwise the same simulator bowls as in the live match.
 */
export function playMatch(classic: Classic, mode: ClassicMode, rng: Rng): PlayedMatch {
  const fixture = fixtureOf(classic, mode);
  const start = Date.parse(fixture.startedAt);
  const script = mode === 'replay' ? deliveriesOf(classic, fixture.number) : null;
  const balls: Ball[] = [];
  let state = startMatch(fixture);
  while (!state.result) {
    const delivery = script ? script[ballsBowled(state)]! : nextDelivery(state, rng);
    const seq = state.lastSeq + 1;
    state = applyBall(state, { ...delivery, seq });
    const innings = state.innings[delivery.innings - 1]!;
    const bowledAt = new Date(start + seq * SECONDS_PER_BALL * 1000);
    balls.push(toBall(fixture.matchId, seq, delivery, innings, bowledAt));
  }
  return { fixture, state, balls };
}
