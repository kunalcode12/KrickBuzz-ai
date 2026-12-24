import {
  applyDelivery,
  BALLS_PER_OVER,
  playerInfo,
  startInnings,
  SUBSTITUTE,
  surname,
  type Delivery,
  type ExtraType,
  type FixtureTeam,
  type InningsState,
  type MatchState,
  type ScoreLine,
  type WicketKind,
} from '@krikbuzz/shared';
import { seededRng, type Rng } from '../simulator/rng';
import { playDot, playShot, wicketDetail } from '../simulator/shots';

export type Competition = 'ipl' | 'worldcup';

/** A real match. The files in `matches/` are written by `tools/classics/import.mjs`. */
export interface Classic {
  id: string;
  competition: Competition;
  title: string;
  date: string;
  venue: string;
  tagline: string;
  /** Three players for the poster. */
  stars: string[];
  toss: { wonBy: string; chose: 'bat' | 'field' };
  /** The side that batted first comes first. */
  teams: [FixtureTeam, FixtureTeam];
  scores: [ScoreLine, ScoreLine];
  result: string;
  /**
   * Both innings, one line per over, written the way a scorer would:
   * "Malinga: 1, 1, 2, 1W run out, 2, W lbw". A ball has the same label as in the app. Who faces is
   * not written down, because it follows from the runs.
   */
  innings: [string[], string[]];
}

const EXTRAS = { wd: 'wide', nb: 'noball', b: 'bye', lb: 'legbye' } as const;
const LABELS: Record<ExtraType, string> = { wide: 'wd', noball: 'nb', bye: 'b', legbye: 'lb' };

const BALL =
  /^(?<runs>\d+)?(?<extra>wd|nb|lb|b)?(?<out>W (?<kind>bowled|caught|lbw|stumped|run out|hit wicket)(?: (?<fielder>[^(]+?))?)?(?<other> \(non-striker\))?(?<crossed> \(crossed\))?$/;

/** The label for one ball. `readBall` turns it back into the same ball. */
export function writeBall(d: Delivery): string {
  const { extraType, extras, batRuns, wicket, detail } = d;
  let label: string;
  if (extraType === 'noball') label = `${batRuns || ''}nb`;
  else if (extraType)
    label = `${extraType === 'wide' && extras === 1 ? '' : extras}${LABELS[extraType]}`;
  else label = String(batRuns);

  if (wicket) {
    const by = wicket.fielder ? ` ${surname(wicket.fielder)}` : '';
    label = `${label === '0' ? '' : label}W ${wicket.kind}${by}`;
    if (wicket.player === d.nonStriker) label += ' (non-striker)';
  }
  return detail.crossed ? `${label} (crossed)` : label;
}

type Ball = Pick<Delivery, 'batRuns' | 'extras' | 'extraType' | 'wicket'> & { crossed: boolean };

function readBall(text: string, innings: InningsState): Ball {
  const parts = BALL.exec(text)?.groups;
  if (!parts) throw new Error(`Cannot read the ball "${text}"`);
  const extraType = parts.extra ? EXTRAS[parts.extra as keyof typeof EXTRAS] : null;
  const runs = Number(parts.runs ?? (extraType === 'wide' ? 1 : 0));
  const offTheBat = extraType === null || extraType === 'noball';
  const kind = parts.kind as WicketKind | undefined;
  return {
    batRuns: offTheBat ? runs : 0,
    extras: extraType === 'noball' ? 1 : offTheBat ? 0 : runs,
    extraType,
    wicket: kind
      ? {
          kind,
          player: (parts.other ? innings.nonStriker : innings.striker)!,
          ...(parts.fielder && { fielder: whoIs(parts.fielder, innings.bowling) }),
        }
      : null,
    crossed: parts.crossed !== undefined,
  };
}

function whoIs(short: string, team: FixtureTeam): string {
  if (short === SUBSTITUTE) return SUBSTITUTE;
  const name = team.lineup.find((player) => surname(player) === short);
  if (!name) throw new Error(`Nobody called ${short} played for ${team.name}`);
  return name;
}

/**
 * A scorecard says how many runs a ball brought, not where it went. The length, the line and the
 * shot are filled in to fit, always in the same way for the same match.
 */
function pictureOf(ball: Ball, bowler: string, keeper: string, rng: Rng): Delivery['detail'] {
  const style = playerInfo(bowler).bowls ?? 'pace';
  if (ball.wicket) return wicketDetail(rng, ball.wicket, { bowler, keeper, style });
  switch (ball.extraType) {
    case 'wide':
    case 'bye':
      return {
        length: 'Full',
        line: 'wide of off stump',
        shot: 'left alone',
        region: 'the keeper',
      };
    case 'legbye':
      return { length: 'Good length', line: 'on the pads', shot: 'missed', region: 'fine leg' };
  }
  if (ball.batRuns === 0) return playDot(rng, style);
  const landing = ball.batRuns === 6 ? 'six' : ball.batRuns === 4 ? 'four' : 'ground';
  return playShot(rng, landing, style);
}

const seedOf = (id: string) => [...id].reduce((sum, c) => (sum * 31 + c.charCodeAt(0)) | 0, 7);

/** Every ball of a real match in order, ready to be bowled again. */
export function deliveriesOf(classic: Classic, fixture: number): Delivery[] {
  const rng = seededRng(seedOf(classic.id));
  const [first, second] = classic.teams;
  const all: Delivery[] = [];
  let target: number | null = null;

  for (const [i, overs] of classic.innings.entries()) {
    const [batting, bowling] = i === 0 ? [first, second] : [second, first];
    let innings = startInnings(i === 0 ? 1 : 2, batting, bowling, target);
    for (const [over, line] of overs.entries()) {
      const [short, balls] = line.split(': ') as [string, string];
      const bowler = whoIs(short, bowling);
      for (const text of balls.split(', ')) {
        const { crossed, ...ball } = readBall(text, innings);
        const picture = pictureOf({ ...ball, crossed }, bowler, bowling.keeper, rng);
        const delivery: Delivery = {
          fixture,
          innings: innings.number,
          over,
          ball: (innings.legalBalls % BALLS_PER_OVER) + 1,
          batter: innings.striker!,
          nonStriker: innings.nonStriker!,
          bowler,
          ...ball,
          detail: crossed ? { ...picture, crossed } : picture,
        };
        all.push(delivery);
        innings = applyDelivery(innings, delivery);
      }
    }
    target = innings.runs + 1;
  }
  return all;
}

/** How many balls of the current fixture have been bowled, wides and no-balls included. */
export const ballsBowled = (state: MatchState): number =>
  state.innings.flatMap((i) => i.overs).reduce((sum, over) => sum + over.balls.length, 0);
