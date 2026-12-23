export type TeamColour = 'coral' | 'violet' | 'sky' | 'mint' | 'rose' | 'lime' | 'teal' | 'orange';

export interface FixtureTeam {
  code: string;
  name: string;
  city: string;
  colour: TeamColour;
  /** Eleven names in batting order. Names are unique across all teams, so they double as ids. */
  lineup: string[];
  keeper: string;
}

/**
 * One complete game. The demo match plays fixture after fixture forever under the same match id,
 * so `number` tells the loops apart.
 */
export interface Fixture {
  matchId: string;
  number: number;
  /** The side batting first comes first. */
  teams: [FixtureTeam, FixtureTeam];
  toss: { wonBy: string; chose: 'bat' | 'field' };
  venue: string;
  startedAt: string;
}

export type InningsNumber = 1 | 2;
export type ExtraType = 'wide' | 'noball' | 'bye' | 'legbye';
export type WicketKind = 'bowled' | 'caught' | 'lbw' | 'stumped' | 'run out';

export interface Wicket {
  kind: WicketKind;
  player: string;
  fielder?: string;
}

/** How the ball was bowled and played. Commentary is written from this and nothing else. */
export interface BallDetail {
  length: string;
  line: string;
  shot: string;
  region: string;
}

/** What happened on the pitch, before it is saved and numbered. */
export interface Delivery {
  fixture: number;
  innings: InningsNumber;
  /** Zero based, so it matches the number before the dot in "14.3". */
  over: number;
  /** 1 to 6. A wide or no-ball shares its number with the ball that replaces it. */
  ball: number;
  batter: string;
  nonStriker: string;
  bowler: string;
  batRuns: number;
  extras: number;
  extraType: ExtraType | null;
  wicket: Wicket | null;
  detail: BallDetail;
}

export interface ScoreLine {
  runs: number;
  wickets: number;
  /** Legal balls only, for example "14.3". */
  overs: string;
  legalBalls: number;
  runRate: number;
}

/** A saved ball, exactly as it goes over the WebSocket and out of the REST API. */
export interface Ball extends Delivery {
  type: 'ball';
  matchId: string;
  seq: number;
  runs: number;
  legal: boolean;
  score: ScoreLine;
  commentary: string;
  commentaryBy: 'auto' | 'ai';
  bowledAt: string;
}

export interface BatterLine {
  name: string;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  /** For example "c Kurian b Warrier". Null while not out. */
  dismissal: string | null;
}

export interface BowlerLine {
  name: string;
  legalBalls: number;
  maidens: number;
  runs: number;
  wickets: number;
  dots: number;
  wides: number;
  noBalls: number;
}

export type BallMarkKind = 'dot' | 'run' | 'four' | 'six' | 'wicket' | 'extra';

export interface BallMark {
  label: string;
  kind: BallMarkKind;
}

export interface OverLine {
  over: number;
  bowler: string;
  runs: number;
  /** Runs charged to the bowler, which leaves out byes and leg byes. */
  conceded: number;
  wickets: number;
  balls: BallMark[];
  total: { runs: number; wickets: number };
  complete: boolean;
}

export interface FallOfWicket {
  wicket: number;
  player: string;
  runs: number;
  overs: string;
}

export interface Partnership {
  wicket: number;
  batters: [string, string];
  runs: number;
  balls: number;
}

export interface Extras {
  wides: number;
  noBalls: number;
  byes: number;
  legByes: number;
}

export interface InningsState {
  number: InningsNumber;
  batting: FixtureTeam;
  bowling: FixtureTeam;
  runs: number;
  wickets: number;
  legalBalls: number;
  extras: Extras;
  batters: BatterLine[];
  bowlers: BowlerLine[];
  overs: OverLine[];
  falls: FallOfWicket[];
  partnerships: Partnership[];
  striker: string | null;
  nonStriker: string | null;
  bowler: string | null;
  freeHit: boolean;
  target: number | null;
  closed: boolean;
}

export interface MatchResult {
  /** Team code, or null for a tie. */
  winner: string | null;
  text: string;
}

export interface MatchState {
  fixture: Fixture;
  innings: InningsState[];
  lastSeq: number;
  result: MatchResult | null;
}

export interface OverRef {
  innings: InningsNumber;
  over: number;
}
