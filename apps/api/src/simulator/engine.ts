import {
  BALLS_PER_OVER,
  chaseOf,
  currentInnings,
  OVERS_PER_SIDE,
  type Delivery,
  type ForcedOutcome,
  type InningsState,
  type MatchState,
  type Wicket,
} from '@krikbuzz/shared';
import { choose, weighted, type Rng } from './rng';
import { playDot, playShot } from './shots';
import { playerNamed, type Player } from './teams';

const MAX_OVERS_PER_BOWLER = 4;

type Outcome = 0 | 1 | 2 | 3 | 4 | 6 | 'wicket';

/** Roughly how often each thing happens in a T20, before anybody's skill is considered. */
const BASE: Record<Outcome, number> = {
  0: 0.33,
  1: 0.4,
  2: 0.065,
  3: 0.004,
  4: 0.112,
  6: 0.05,
  wicket: 0.044,
};

const oversBowled = (innings: InningsState, name: string) =>
  innings.overs.filter((o) => o.bowler === name).length;

/** Can the remaining overs be bowled without anyone going twice in a row? Busiest first is optimal. */
function canFinish(left: Map<string, number>, previous: string, overs: number): boolean {
  const pool = new Map(left);
  for (let i = 0; i < overs; i++) {
    let next: string | undefined;
    for (const [name, n] of pool) {
      if (n > 0 && name !== previous && (!next || n > pool.get(next)!)) next = name;
    }
    if (!next) return false;
    pool.set(next, pool.get(next)! - 1);
    previous = next;
  }
  return true;
}

export function chooseBowler(innings: InningsState, over: number, rng: Rng): string {
  const previous = innings.overs.at(-1)?.bowler;
  const squad = innings.bowling.lineup.map(playerNamed).filter((p) => p.bowling > 0);
  const left = new Map(
    squad.map((p) => [p.name, MAX_OVERS_PER_BOWLER - oversBowled(innings, p.name)]),
  );
  const available = squad.filter((p) => p.name !== previous && left.get(p.name)! > 0);
  const workable = available.filter((p) => {
    const after = new Map(left).set(p.name, left.get(p.name)! - 1);
    return canFinish(after, p.name, OVERS_PER_SIDE - over - 1);
  });

  const middle = over >= 6 && over < 15;
  return weighted(
    rng,
    workable.map((p) => {
      const suits = p.style === 'spin' ? (middle ? 1.6 : 0.5) : middle ? 0.8 : 1.4;
      return [p.name, (p.bowling / 60) ** 2 * suits] as const;
    }),
  );
}

function outcomeWeights(innings: InningsState, over: number, batter: Player, bowler: Player) {
  const w = { ...BASE };
  const edge = (batter.batting - bowler.bowling) / 100;
  const facing = innings.batters.find((b) => b.name === batter.name);
  const settled = (facing?.balls ?? 0) > 15;

  const scale = (keys: Outcome[], by: number) => {
    for (const key of keys) w[key] *= Math.max(0.15, by);
  };

  scale([4, 6], 1 + 0.6 * edge + (settled ? 0.12 : 0));
  scale(['wicket'], 1 - 0.9 * edge - (settled ? 0.1 : 0));
  scale([0], 1 - 0.3 * edge);

  if (over < 6) {
    scale([4], 1.25);
    scale([1], 0.85);
  } else if (over >= 16) {
    scale([6], 1.8);
    scale([4], 1.15);
    scale(['wicket'], 1.5);
    scale([0], 0.85);
  }

  const chase = chaseOf(innings);
  if (chase && chase.requiredRate > 9) {
    const push = Math.min(chase.requiredRate - 9, 6);
    scale([4, 6], 1 + 0.07 * push);
    scale(['wicket'], 1 + 0.08 * push);
  } else if (chase && chase.requiredRate < 6) {
    scale(['wicket'], 0.8);
  }
  return w;
}

function takeWicket(
  innings: InningsState,
  base: Pick<Delivery, 'batter' | 'nonStriker' | 'bowler'>,
  bowler: Player,
  rng: Rng,
): Pick<Delivery, 'wicket' | 'detail' | 'batRuns'> {
  const { keeper, lineup } = innings.bowling;
  const kind = weighted(rng, [
    ['caught', 50],
    ['caught behind', 11],
    ['caught and bowled', 3],
    ['bowled', 18],
    ['lbw', 9],
    ['run out', 6],
    ['stumped', bowler.style === 'spin' ? 8 : 0],
  ] as const);
  const onTheStumps = (length: string[]) => ({
    length: choose(rng, length),
    line: 'on the stumps',
    shot: 'missed',
    region: 'the stumps',
  });
  const out = (wicket: Wicket, detail: Delivery['detail'], batRuns = 0) => ({
    wicket,
    detail,
    batRuns,
  });

  switch (kind) {
    case 'bowled':
      return out({ kind, player: base.batter }, onTheStumps(['Yorker', 'Full', 'Good length']));
    case 'lbw':
      return out({ kind, player: base.batter }, onTheStumps(['Full', 'Good length']));
    case 'stumped':
      return out(
        { kind, player: base.batter, fielder: keeper },
        { length: 'Good length', line: 'outside off', shot: 'missed', region: 'the stumps' },
      );
    case 'caught behind':
      return out(
        { kind: 'caught', player: base.batter, fielder: keeper },
        {
          length: choose(rng, ['Good length', 'Short of a length']),
          line: 'outside off',
          shot: 'edged',
          region: 'behind the stumps',
        },
      );
    case 'caught and bowled':
      return out(
        { kind: 'caught', player: base.batter, fielder: bowler.name },
        { length: 'Full', line: 'on the stumps', shot: 'pushed', region: 'the bowler' },
      );
    case 'run out': {
      const player = rng() < 0.5 ? base.batter : base.nonStriker;
      const fielder = choose(
        rng,
        lineup.filter((n) => n !== bowler.name),
      );
      return out(
        { kind, player, fielder },
        playShot(rng, 'ground', bowler.style),
        rng() < 0.3 ? 1 : 0,
      );
    }
    case 'caught': {
      const fielder = choose(
        rng,
        lineup.filter((n) => n !== bowler.name && n !== keeper),
      );
      return out({ kind, player: base.batter, fielder }, playShot(rng, 'caught', bowler.style));
    }
  }
}

/**
 * Decides the next ball from the state of the game. Pure apart from the random numbers it is given.
 * `forced` lets an admin ask for a particular result.
 */
export function nextDelivery(state: MatchState, rng: Rng, forced?: ForcedOutcome): Delivery {
  const innings = currentInnings(state);
  const over = Math.floor(innings.legalBalls / BALLS_PER_OVER);
  const sameOver = innings.overs.at(-1)?.over === over;
  const bowler = playerNamed(sameOver ? innings.bowler! : chooseBowler(innings, over, rng));
  const batter = playerNamed(innings.striker!);

  const base: Delivery = {
    fixture: state.fixture.number,
    innings: innings.number,
    over,
    ball: (innings.legalBalls % BALLS_PER_OVER) + 1,
    batter: batter.name,
    nonStriker: innings.nonStriker!,
    bowler: bowler.name,
    batRuns: 0,
    extras: 0,
    extraType: null,
    wicket: null,
    detail: { length: 'Full', line: 'wide of off stump', shot: 'left alone', region: 'the keeper' },
  };

  const extra = forced
    ? { wide: 'wide', noball: 'noball' }[forced as 'wide' | 'noball']
    : weighted(rng, [
        ['none', 950],
        ['wide', 31],
        ['noball', 4],
        ['bye', 4],
        ['legbye', 11],
      ] as const);

  if (extra === 'wide') return { ...base, extraType: 'wide', extras: rng() < 0.04 ? 5 : 1 };
  if (extra === 'bye') return { ...base, extraType: 'bye', extras: rng() < 0.2 ? 4 : 1 };
  if (extra === 'legbye') {
    const detail = {
      length: 'Good length',
      line: 'on the pads',
      shot: 'missed',
      region: 'fine leg',
    };
    return { ...base, extraType: 'legbye', extras: 1, detail };
  }
  if (extra === 'noball') {
    const batRuns = forced
      ? 0
      : weighted(rng, [
          [0, 4],
          [1, 4],
          [4, 2],
          [6, 1],
        ] as const);
    const landing = batRuns === 6 ? 'six' : batRuns === 4 ? 'four' : 'ground';
    const detail = playShot(rng, landing, bowler.style);
    return { ...base, extraType: 'noball', extras: 1, batRuns, detail };
  }

  const fromAdmin = { dot: 0, single: 1, four: 4, six: 6, wicket: 'wicket' } as const;
  let outcome: Outcome;
  if (forced) outcome = fromAdmin[forced as keyof typeof fromAdmin];
  else {
    const w = outcomeWeights(innings, over, batter, bowler);
    outcome = weighted<Outcome>(rng, [
      [0, w[0]],
      [1, w[1]],
      [2, w[2]],
      [3, w[3]],
      [4, w[4]],
      [6, w[6]],
      ['wicket', w.wicket],
    ]);
  }

  if (outcome === 'wicket') {
    // Nobody can be caught, bowled or lbw off a free hit.
    if (innings.freeHit) return { ...base, detail: playDot(rng, bowler.style) };
    return { ...base, ...takeWicket(innings, base, bowler, rng) };
  }
  if (outcome === 0) return { ...base, detail: playDot(rng, bowler.style) };
  const landing = outcome === 6 ? 'six' : outcome === 4 ? 'four' : 'ground';
  return { ...base, batRuns: outcome, detail: playShot(rng, landing, bowler.style) };
}
