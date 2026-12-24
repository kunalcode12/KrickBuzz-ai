import type { BallDetail, BowlingStyle, Wicket } from '@krikbuzz/shared';
import { choose, type Rng } from './rng';

interface Shot {
  shot: string;
  lengths: string[];
  lines: string[];
  /** Where it goes along the ground, for a boundary, for six, and when it is caught. */
  ground: string[];
  four: string[];
  six: string[];
  caught: string[];
  onlyAgainst?: BowlingStyle;
}

const SHOTS: Shot[] = [
  {
    shot: 'driven',
    lengths: ['Full'],
    lines: ['outside off', 'on the stumps'],
    ground: ['cover', 'extra cover', 'mid-off', 'long-off'],
    four: ['cover', 'extra cover', 'long-off'],
    six: ['long-off', 'extra cover'],
    caught: ['cover', 'mid-off', 'extra cover'],
  },
  {
    shot: 'pulled',
    lengths: ['Short', 'Short of a length'],
    lines: ['on the body', 'outside off'],
    ground: ['midwicket', 'square leg', 'deep midwicket'],
    four: ['square leg', 'midwicket'],
    six: ['deep midwicket', 'deep square leg'],
    caught: ['deep midwicket', 'deep square leg'],
  },
  {
    shot: 'cut',
    lengths: ['Short', 'Short of a length'],
    lines: ['well outside off', 'outside off'],
    ground: ['point', 'backward point', 'deep cover'],
    four: ['point', 'backward point'],
    six: ['deep point'],
    caught: ['point', 'backward point'],
  },
  {
    shot: 'flicked',
    lengths: ['Full', 'Good length'],
    lines: ['on the pads'],
    ground: ['midwicket', 'square leg', 'fine leg'],
    four: ['fine leg', 'square leg'],
    six: ['deep square leg', 'fine leg'],
    caught: ['square leg', 'midwicket'],
  },
  {
    shot: 'worked',
    lengths: ['Good length', 'Short of a length'],
    lines: ['on the stumps', 'on the pads'],
    ground: ['midwicket', 'mid-on', 'square leg'],
    four: [],
    six: [],
    caught: ['midwicket'],
  },
  {
    shot: 'pushed',
    lengths: ['Good length', 'Full'],
    lines: ['on the stumps', 'outside off'],
    ground: ['cover', 'mid-off', 'mid-on', 'point'],
    four: [],
    six: [],
    caught: ['cover'],
  },
  {
    shot: 'lofted',
    lengths: ['Full', 'Good length'],
    lines: ['on the stumps', 'outside off'],
    ground: [],
    four: ['long-on', 'long-off'],
    six: ['long-on', 'long-off', 'deep midwicket'],
    caught: ['long-on', 'long-off', 'deep midwicket'],
  },
  {
    shot: 'edged',
    lengths: ['Good length', 'Short of a length'],
    lines: ['outside off'],
    ground: ['third man'],
    four: ['third man', 'fine leg'],
    six: [],
    caught: [],
  },
  {
    shot: 'swept',
    lengths: ['Full', 'Good length'],
    lines: ['on the stumps', 'on the pads'],
    ground: ['square leg', 'fine leg'],
    four: ['fine leg', 'square leg'],
    six: ['deep square leg'],
    caught: ['deep square leg'],
    onlyAgainst: 'spin',
  },
];

const NO_CONTACT: BallDetail[] = [
  { length: 'Good length', line: 'on the stumps', shot: 'defended', region: 'the pitch' },
  { length: 'Full', line: 'on the stumps', shot: 'defended', region: 'the pitch' },
  { length: 'Good length', line: 'outside off', shot: 'left alone', region: 'the keeper' },
  { length: 'Good length', line: 'outside off', shot: 'swung at and missed', region: 'the keeper' },
  { length: 'Yorker', line: 'on the stumps', shot: 'defended', region: 'the pitch' },
];
const BOUNCER: BallDetail = {
  length: 'Short',
  line: 'on the body',
  shot: 'ducked under',
  region: 'the keeper',
};

type Landing = 'ground' | 'four' | 'six' | 'caught';

export function playShot(rng: Rng, landing: Landing, style: BowlingStyle): BallDetail {
  const options = SHOTS.filter(
    (s) => s[landing].length > 0 && (!s.onlyAgainst || s.onlyAgainst === style),
  );
  const shot = choose(rng, options);
  return {
    length: choose(rng, shot.lengths),
    line: choose(rng, shot.lines),
    shot: shot.shot,
    region: choose(rng, shot[landing]),
  };
}

export function playDot(rng: Rng, style: BowlingStyle): BallDetail {
  if (rng() < 0.45) return playShot(rng, 'ground', style);
  if (style === 'pace' && rng() < 0.12) return BOUNCER;
  return choose(rng, NO_CONTACT);
}

/** How a wicket looked. Who took it decides what the ball and the shot must have been. */
export function wicketDetail(
  rng: Rng,
  { kind, fielder }: Pick<Wicket, 'kind' | 'fielder'>,
  { bowler, keeper, style }: { bowler: string; keeper: string; style: BowlingStyle },
): BallDetail {
  const missed = (lengths: string[], line = 'on the stumps'): BallDetail => ({
    length: choose(rng, lengths),
    line,
    shot: 'missed',
    region: 'the stumps',
  });
  switch (kind) {
    case 'bowled':
      return missed(['Yorker', 'Full', 'Good length']);
    case 'lbw':
      return missed(['Full', 'Good length']);
    case 'stumped':
      return missed(['Good length'], 'outside off');
    case 'hit wicket':
      return missed(['Short of a length']);
    case 'run out':
      return playShot(rng, 'ground', style);
    case 'caught':
      if (fielder === bowler) {
        return { length: 'Full', line: 'on the stumps', shot: 'pushed', region: 'the bowler' };
      }
      if (fielder === keeper) {
        return {
          length: choose(rng, ['Good length', 'Short of a length']),
          line: 'outside off',
          shot: 'edged',
          region: 'behind the stumps',
        };
      }
      return playShot(rng, 'caught', style);
  }
}
