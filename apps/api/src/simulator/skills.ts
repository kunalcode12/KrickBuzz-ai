import { playerInfo, type BowlingStyle } from '@krikbuzz/shared';
import table from '../classics/skills.json';

export interface Player {
  name: string;
  /** Skill from 0 to 100. */
  batting: number;
  /** Zero means the player never bowls. */
  bowling: number;
  style: BowlingStyle;
}

const SKILLS = table as Record<string, number[] | undefined>;

/**
 * Somebody we have no record of is an average player who also bowls. A match can be going on when a
 * side changes, and giving up on an old name would stop it for good.
 */
const AVERAGE = [50, 60];

export function playerNamed(name: string): Player {
  const [batting, bowling] = (SKILLS[name] ?? AVERAGE) as [number, number];
  return { name, batting, bowling, style: playerInfo(name).bowls ?? 'pace' };
}
