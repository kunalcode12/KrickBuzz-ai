import {
  chaseOf,
  currentInnings,
  extrasTotal,
  runRate,
  strikeRate,
  surname,
  type Ball,
  type BatterLine,
  type BowlerLine,
  type FallOfWicket,
  type FixtureTeam,
  type InningsState,
  type MatchState,
  type OverLine,
} from '@krikbuzz/shared';
import {
  boundaries,
  dotBalls,
  economy,
  howOut,
  landmark,
  oversText,
  phase,
  PHASES,
  plural,
  scoreAt,
  scoreOf,
  totalOf,
  type PhaseName,
} from '../matches/stats';

/** One true statement about the match, and the players or teams it is about. */
export interface Fact {
  about: string[];
  text: string;
}

/** Turns the live scorecard and the stored balls into statements. Every number here is computed. */
export class MatchFacts {
  constructor(
    readonly state: MatchState,
    readonly balls: Ball[],
  ) {}

  get now(): InningsState {
    return currentInnings(this.state);
  }

  inningsOf(player: string, role: 'batting' | 'bowling'): InningsState | null {
    return this.state.innings.find((i) => i[role].lineup.includes(player)) ?? null;
  }

  private teamOf(player: string): FixtureTeam {
    return this.state.fixture.teams.find((team) => team.lineup.includes(player))!;
  }

  score(innings: InningsState): Fact {
    const rate = runRate(innings.runs, innings.legalBalls);
    return {
      about: [innings.batting.name],
      text: `${innings.batting.name} ${innings.closed ? 'finished on' : 'are'} ${scoreOf(innings)} after ${oversText(innings.legalBalls)} in innings ${innings.number}, run rate ${rate}.`,
    };
  }

  /** Where the match stands: always worth telling the model. */
  situation(): Fact[] {
    const { fixture, result } = this.state;
    const facts = this.state.innings.map((innings) => this.score(innings));
    const chase = this.chase();
    if (chase) facts.push(chase);
    if (result) facts.push({ about: [], text: `Result: ${result.text}.` });
    facts.push({
      about: [],
      text: `Match: ${fixture.teams[0].name} (${fixture.teams[0].code}) batted first against ${fixture.teams[1].name} (${fixture.teams[1].code}).`,
    });
    return facts;
  }

  chase(): Fact | null {
    const innings = this.now;
    const chase = chaseOf(innings);
    if (!chase || innings.closed) return null;
    return {
      about: [innings.batting.name],
      text: `${innings.batting.name} are chasing ${innings.target}. They need ${plural(chase.need, 'run')} from ${plural(chase.ballsLeft, 'ball')}, a required rate of ${chase.requiredRate}, with ${plural(10 - innings.wickets, 'wicket')} in hand.`,
    };
  }

  batter(line: BatterLine): Fact {
    return {
      about: [line.name],
      text: `${line.name} batting for ${this.teamOf(line.name).name}: ${plural(line.runs, 'run')}${landmark(line.runs)}, off ${plural(line.balls, 'ball')}, ${plural(line.fours, 'four')}, ${plural(line.sixes, 'six', 'sixes')}, strike rate ${strikeRate(line.runs, line.balls)}, ${line.dismissal ? `out, ${howOut(line.dismissal)}` : 'not out'}.`,
    };
  }

  bowler(line: BowlerLine): Fact {
    return {
      about: [line.name],
      text: `${line.name} bowling for ${this.teamOf(line.name).name}: ${oversText(line.legalBalls)}, ${plural(line.maidens, 'maiden')}, ${plural(line.runs, 'run')} given away, ${plural(line.wickets, 'wicket')}, economy ${economy(line)}, ${plural(line.dots, 'dot ball')}, ${plural(line.wides, 'wide')}, ${plural(line.noBalls, 'no-ball')}.`,
    };
  }

  /** Everything known about one player, including that they have not done something yet. */
  player(name: string): Fact[] {
    const facts: Fact[] = [];
    const batted = this.inningsOf(name, 'batting');
    const bowled = this.inningsOf(name, 'bowling');
    const bat = batted?.batters.find((b) => b.name === name);
    const bowl = bowled?.bowlers.find((b) => b.name === name);
    const team = this.teamOf(name);
    facts.push({
      about: [name],
      text: `${name} plays for ${team.name}${team.keeper === name ? ' and keeps wicket' : ''}.`,
    });
    if (bat) facts.push(this.batter(bat));
    else facts.push({ about: [name], text: `${name} has not batted in this match so far.` });
    if (bowl) facts.push(this.bowler(bowl));
    else facts.push({ about: [name], text: `${name} has not bowled in this match so far.` });

    const fall = batted?.falls.find((f) => f.player === name);
    if (batted && fall) facts.push(this.fall(batted, fall));
    const victims = this.balls.filter(
      (b) => b.bowler === name && b.wicket && b.wicket.kind !== 'run out',
    );
    if (victims.length > 0) {
      const names = victims.map((b) => b.wicket!.player);
      facts.push({ about: [name, ...names], text: `${name} dismissed ${names.join(', ')}.` });
    }
    return facts;
  }

  matchup(batter: string, bowler: string): Fact | null {
    const faced = this.balls.filter((b) => b.batter === batter && b.bowler === bowler);
    if (faced.length === 0) return null;
    const runs = faced.reduce((sum, b) => sum + b.batRuns, 0);
    const balls = faced.filter((b) => b.extraType !== 'wide').length;
    const out = faced.some((b) => b.wicket?.player === batter && b.wicket.kind !== 'run out');
    return {
      about: [batter, bowler],
      text: `${batter} against ${bowler}: ${plural(runs, 'run')} off ${plural(balls, 'ball')}, ${out ? 'and out' : 'not dismissed'} by ${surname(bowler)}.`,
    };
  }

  /** Names both sides. From one alone, a model may take the bowler for one of the batting team. */
  over(innings: InningsState, over: OverLine): Fact {
    const marks = over.balls.map((b) => b.label).join(' ');
    return {
      about: [over.bowler],
      text: `Over ${over.over + 1} of innings ${innings.number}, bowled by ${over.bowler} for ${innings.bowling.name}: ${plural(over.runs, 'run')}, ${plural(over.wickets, 'wicket')} (${marks})${over.complete ? '' : ', still going on'}. ${innings.batting.name} were ${over.total.runs}/${over.total.wickets} after it.`,
    };
  }

  ball(ball: Ball): Fact {
    const about = [ball.batter, ball.bowler, ...(ball.wicket ? [ball.wicket.player] : [])];
    return { about, text: `Ball ${ball.over}.${ball.ball}: ${ball.commentary}` };
  }

  partnerships(innings: InningsState): Fact[] {
    return innings.partnerships.map((p, i) => ({
      about: [...p.batters, innings.batting.name],
      text: `Partnership for wicket ${p.wicket} of ${innings.batting.name}${i === innings.partnerships.length - 1 && !innings.closed ? ' (batting now)' : ''}: ${p.batters.join(' and ')}, ${plural(p.runs, 'run')} off ${plural(p.balls, 'ball')}.`,
    }));
  }

  falls(innings: InningsState): Fact[] {
    if (innings.falls.length === 0) {
      return [
        { about: [innings.batting.name], text: `${innings.batting.name} have not lost a wicket.` },
      ];
    }
    return innings.falls.map((f) => this.fall(innings, f));
  }

  /** Says whose total it is. "Pillai at 133 runs" sounds as if he had made them. */
  private fall({ batting }: InningsState, { wicket, player, runs, overs }: FallOfWicket): Fact {
    return {
      about: [player, batting.name],
      text: `Wicket ${wicket}: ${player} got out when ${batting.name} were ${runs}/${wicket}, after ${oversText(overs)}.`,
    };
  }

  /** For example "India were 133/4 then, after 12.1 overs." Empty for somebody who is still in. */
  scoreWhenOut(player: string): string {
    const innings = this.inningsOf(player, 'batting');
    const fall = innings?.falls.find((f) => f.player === player);
    if (!innings || !fall) return '';
    return `${innings.batting.name} were ${fall.runs}/${fall.wicket} then, after ${oversText(fall.overs)}.`;
  }

  /** Both innings have a last wicket, so the latest one of the match is named outright. */
  latestWicket(): Fact[] {
    const ball = this.balls.findLast((b) => b.wicket);
    if (!ball) return [];
    const { player, kind } = ball.wicket!;
    // Nobody is credited with a run-out.
    const taker = kind === 'run out' ? [] : [ball.bowler];
    return [
      {
        about: [player, ...taker],
        text: `Latest wicket of the match: ${player}, ${taker[0] ? `taken by ${taker[0]}` : kind}. ${this.scoreWhenOut(player)}`,
      },
    ];
  }

  /** Who came in when, and who went when, in two lines. */
  order({ number, batting, batters, falls }: InningsState): Fact[] {
    const names = batters.map((b) => b.name);
    const wickets = falls.map(
      (f) => `${f.player} at ${f.runs}/${f.wicket} (${oversText(f.overs)})`,
    );
    return [
      `${batting.name} batted in this order: ${names.join(', ')}.`,
      falls.length > 0
        ? `Wickets of ${batting.name} in innings ${number}, in order: ${wickets.join(', ')}.`
        : `${batting.name} have not lost a wicket.`,
    ].map((text) => ({ about: [batting.name, ...names], text }));
  }

  extras(innings: InningsState): Fact {
    const { wides, noBalls, byes, legByes } = innings.extras;
    return {
      about: [innings.bowling.name, innings.batting.name],
      text: `${innings.bowling.name} gave away ${plural(extrasTotal(innings.extras), 'extra')} in innings ${innings.number}: ${plural(wides, 'wide')}, ${plural(noBalls, 'no-ball')}, ${plural(byes, 'bye')}, ${plural(legByes, 'leg bye')}.`,
    };
  }

  boundaries(innings: InningsState): Fact {
    const { fours, sixes } = boundaries(innings);
    return {
      about: [innings.batting.name],
      text: `${innings.batting.name} hit ${plural(fours, 'four')} and ${plural(sixes, 'six', 'sixes')} in innings ${innings.number}, ${plural(fours + sixes, 'boundary', 'boundaries')} in all.`,
    };
  }

  /** Every six or four in the order they were hit, for questions like "who hit the first six?" */
  boundaryList(innings: InningsState, runs: 4 | 6): Fact[] {
    return this.balls
      .filter((b) => b.innings === innings.number && b.batRuns === runs)
      .map((b, i) => ({
        about: [b.batter],
        text: `${runs === 6 ? 'Six' : 'Four'} number ${i + 1} of innings ${innings.number}: ${b.batter} off ${b.bowler}, ball ${b.over}.${b.ball}.`,
      }));
  }

  dots(innings: InningsState): Fact {
    return {
      about: [innings.batting.name, innings.bowling.name],
      text: `${innings.bowling.name} bowled ${plural(dotBalls(innings), 'dot ball')} in innings ${innings.number}.`,
    };
  }

  phase(innings: InningsState, name: PhaseName): Fact | null {
    const total = phase(innings, name);
    if (!total) return null;
    const { label, from, to } = PHASES[name];
    return {
      about: [innings.batting.name],
      text: `${innings.batting.name} in ${label} (overs ${from + 1} to ${to + 1}) of innings ${innings.number}: ${plural(total.runs, 'run')} for ${plural(total.wickets, 'wicket')}${total.complete ? '' : ', so far'}.`,
    };
  }

  recentOvers(innings: InningsState, count: number): Fact | null {
    const overs = innings.overs.filter((o) => o.complete).slice(-count);
    if (overs.length === 0) return null;
    const { runs, wickets } = totalOf(overs);
    return {
      about: [innings.batting.name],
      text: `${innings.batting.name} in the last ${plural(overs.length, 'completed over')}: ${plural(runs, 'run')} for ${plural(wickets, 'wicket')}.`,
    };
  }

  toss(): Fact {
    const { teams, toss } = this.state.fixture;
    const winner = teams.find((t) => t.code === toss.wonBy)!;
    return {
      about: [winner.name],
      text: `${winner.name} won the toss and chose to ${toss.chose === 'bat' ? 'bat' : 'field'} first.`,
    };
  }

  venue(): Fact {
    return { about: [], text: `The match is being played at ${this.state.fixture.venue}.` };
  }

  lineups(): Fact[] {
    return this.state.fixture.teams.map((team) => ({
      about: [team.name, ...team.lineup],
      text: `${team.name} line-up: ${team.lineup.join(', ')}. Wicketkeeper: ${team.keeper}.`,
    }));
  }

  atTheCrease(): Fact[] {
    const { striker, nonStriker, bowler, batters, bowlers } = this.now;
    const facts: Fact[] = [];
    for (const [name, role] of [
      [striker, 'on strike'],
      [nonStriker, 'at the other end'],
    ] as const) {
      const line = batters.find((b) => b.name === name);
      if (line) {
        facts.push({
          about: [line.name],
          text: `${line.name} is batting for ${this.teamOf(line.name).name}, ${role}: ${line.runs} off ${plural(line.balls, 'ball')}.`,
        });
      }
    }
    const bowling = bowlers.find((b) => b.name === bowler);
    if (bowling) {
      facts.push({
        about: [bowling.name],
        text: `${bowling.name} is the current bowler for ${this.teamOf(bowling.name).name}: ${bowling.wickets}/${bowling.runs} from ${oversText(bowling.legalBalls)}.`,
      });
    }
    return facts;
  }

  yetToBat({ batting, batters, closed }: InningsState): Fact {
    const left = batting.lineup.slice(batters.length);
    let text = `Everyone in the ${batting.name} line-up has batted.`;
    if (left.length > 0) {
      text = closed
        ? `These players did not get to bat for ${batting.name}: ${left.join(', ')}.`
        : `Yet to bat for ${batting.name}: ${left.join(', ')}. ${left[0]} is next in.`;
    }
    return { about: [batting.name, ...left], text };
  }

  /** At the present rate. Our own arithmetic, so the model never has to do any. */
  projection(): Fact | null {
    const innings = this.now;
    if (innings.closed || innings.legalBalls === 0) return null;
    const total = Math.round((innings.runs / innings.legalBalls) * 120);
    return {
      about: [innings.batting.name],
      text: `At the current run rate ${innings.batting.name} would reach ${total} in 20 overs.`,
    };
  }

  comparison(): Fact | null {
    const [first, second] = this.state.innings;
    if (!first || !second) return null;
    const balls = second.legalBalls - (second.legalBalls % 6);
    const [then, now] = [scoreAt(first, balls), scoreAt(second, balls)];
    if (!then || !now) return null;
    return {
      about: [first.batting.name, second.batting.name],
      text: `After ${oversText(balls)}: ${first.batting.name} were ${then}, ${second.batting.name} were ${now}.`,
    };
  }
}
