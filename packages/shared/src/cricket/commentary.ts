import { surname } from './players';
import { formatOvers } from './scoring';
import { SUBSTITUTE, type BatterLine, type Delivery, type InningsState } from './types';

/**
 * The instant line that goes out with every ball. It uses the ball's own data, so it is ready in
 * microseconds and is always true. The AI may replace it with something livelier later.
 */

const NO_CONTACT = new Set(['defended', 'left alone', 'swung at and missed', 'ducked under']);

const pick = <T>(options: readonly T[], seed: number): T => options[seed % options.length]!;

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

const scoreOf = (line: BatterLine | undefined) => (line ? `${line.runs} (${line.balls})` : '');

function milestone(d: Delivery, line: BatterLine | undefined): string {
  if (!line || d.batRuns === 0) return '';
  const before = line.runs - d.batRuns;
  for (const mark of [100, 50]) {
    if (before < mark && line.runs >= mark) {
      return ` That is ${mark === 100 ? 'a hundred' : 'fifty'} for ${surname(line.name)}, off ${plural(line.balls, 'ball')}.`;
    }
  }
  return '';
}

function wicketLine(d: Delivery, after: InningsState): string {
  const wicket = d.wicket!;
  const { length, line, shot, region } = d.detail;
  const out = surname(wicket.player);
  const goes = `${out} goes for ${scoreOf(after.batters.find((b) => b.name === wicket.player))}.`;
  const fielder =
    wicket.fielder === SUBSTITUTE
      ? 'the substitute'
      : wicket.fielder
        ? surname(wicket.fielder)
        : 'the fielder';
  switch (wicket.kind) {
    case 'bowled':
      return `out, bowled. ${length} ${line}, past the bat and into the stumps. ${goes}`;
    case 'lbw':
      return `out, lbw. ${length} and hit in front of the stumps. ${goes}`;
    case 'stumped':
      return `out, stumped. Down the pitch, beaten, and ${fielder} takes the bails off. ${goes}`;
    case 'hit wicket':
      return `out, hit wicket. ${out} goes back and knocks the bails off with the bat. ${goes}`;
    case 'run out':
      return `run out. ${out} is short of the crease after a throw from ${fielder} at ${region}. ${goes}`;
    case 'caught':
      if (wicket.fielder === d.bowler)
        return `out, caught and bowled. ${length} ${line}, hit straight back to ${fielder}. ${goes}`;
      if (wicket.fielder === after.bowling.keeper)
        return `out, caught behind. ${length} ${line}, a thin edge through to ${fielder}. ${goes}`;
      return `out, caught. ${length} ${line}, ${shot} in the air and ${fielder} holds it at ${region}. ${goes}`;
  }
}

function extraLine(d: Delivery): string {
  const { region } = d.detail;
  switch (d.extraType) {
    case 'wide':
      return d.extras > 1
        ? `${d.extras} wides. Too wide for the keeper as well, and it runs away.`
        : `wide. ${pick(['Down the leg side.', 'Too far outside off.'], d.ball + d.over)}`;
    case 'noball':
      return d.batRuns > 0
        ? `no-ball, and ${plural(d.batRuns, 'run')} off the bat to ${region}. Free hit to come.`
        : 'no-ball. Free hit to come.';
    case 'bye':
      return `${plural(d.extras, 'bye')}. Past the bat and past the keeper.`;
    default:
      return `${plural(d.extras, 'leg bye')}. Off the pads towards ${region}.`;
  }
}

function runsLine(d: Delivery, seed: number): string {
  const { length, line, shot, region } = d.detail;
  const ball = `${length} ${line}`;
  switch (d.batRuns) {
    case 0:
      return NO_CONTACT.has(shot)
        ? `no run. ${ball}, ${shot}.`
        : `no run. ${ball}, ${shot} straight to ${region}.`;
    case 1:
      return `one run. ${ball}, ${shot} to ${region} ${pick(['for a single', 'and they cross', 'for an easy one'], seed)}.`;
    case 2:
      return `two runs. ${ball}, ${shot} into the gap at ${region} and they come back for the second.`;
    case 3:
      return `three runs. ${ball}, ${shot} past ${region} and hauled in just short of the rope.`;
    case 4:
      return `four. ${ball}, ${shot} ${pick(['through', 'past', 'wide of'], seed)} ${region} and away.`;
    case 5:
      return `five runs. ${ball}, ${shot} to ${region}, and a wild throw lets them keep running.`;
    default:
      return `six. ${ball}, ${shot} ${pick(['over', 'high over', 'clean over'], seed)} ${region}.`;
  }
}

/** `after` is the innings once this ball has been applied, so scores in the line are up to date. */
export function describeBall(d: Delivery, after: InningsState, seed = 0): string {
  const intro = `${surname(d.bowler)} to ${surname(d.batter)}, `;
  if (d.wicket) return intro + wicketLine(d, after);
  const line = after.batters.find((b) => b.name === d.batter);
  const body = d.extraType ? extraLine(d) : runsLine(d, seed);
  return intro + body + milestone(d, line);
}

/** What to add out loud when the over is done. Empty while it is still going on. */
export function speakOver(after: InningsState): string {
  const over = after.overs.at(-1);
  if (!over?.complete) return '';
  return `End of over ${over.over + 1}. ${after.batting.city}, ${after.runs} for ${after.wickets}.`;
}

/** A version short enough to say out loud before the next ball arrives. */
export function speakBall(d: Delivery, after: InningsState): string {
  const batter = surname(d.batter);
  const parts: string[] = [];
  if (d.wicket) {
    const out = after.batters.find((b) => b.name === d.wicket!.player);
    parts.push(`Out! ${surname(d.wicket.player)}, ${d.wicket.kind}, for ${out?.runs ?? 0}.`);
  } else if (d.extraType) {
    parts.push(
      { wide: 'Wide.', noball: 'No ball.', bye: 'Byes.', legbye: 'Leg byes.' }[d.extraType],
    );
  } else if (d.batRuns === 6) parts.push(`Six! ${batter}, over ${d.detail.region}.`);
  else if (d.batRuns === 4) parts.push(`Four! ${batter}, past ${d.detail.region}.`);
  else {
    const said = ['No run.', 'One run.', 'Two runs.', 'Three runs.', '', 'Five runs.'];
    parts.push(said[d.batRuns] ?? '');
  }
  parts.push(speakOver(after));
  return parts.filter(Boolean).join(' ');
}

export const overLabel = (d: Pick<Delivery, 'over' | 'ball'>) => `${d.over}.${d.ball}`;

export const scoreText = (innings: InningsState) =>
  `${innings.runs}/${innings.wickets} (${formatOvers(innings.legalBalls)})`;
