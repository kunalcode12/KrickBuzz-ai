import type { FixtureTeam, InningsNumber } from '@krikbuzz/shared';
import { nicknamesOf, teamNicknames } from './nicknames';

/** One message of a conversation. */
export interface Exchange {
  role: 'user' | 'assistant';
  content: string;
}

/** What a fan is asking about, worked out before any AI is involved. */
export interface Question {
  /** Lower case, without punctuation. */
  text: string;
  players: string[];
  teams: FixtureTeam[];
  innings: InningsNumber | null;
  /** Zero based, like everywhere else on the server. */
  over: number | null;
  /** Set for "14.3": the third ball of the over numbered 14. */
  ball: number | null;
  /** The answer depends on an earlier message, as in "and his strike rate?" */
  isFollowUp: boolean;
  /** Nothing but a name and small words, as in "And Brar?" or "How is he doing?" */
  isGeneral: boolean;
  /** We know what every word means, unlike in "Who bowled the best yorker?" */
  isPlain: boolean;
}

export const NUMBER_WORDS = [
  'first',
  'second',
  'third',
  'fourth',
  'fifth',
  'sixth',
  'seventh',
  'eighth',
  'ninth',
  'tenth',
];

/** Common words that sit one letter away from a player's name. They are never typos of it. */
const ORDINARY_WORDS = new Set(
  `about after again against also average balls batter batters batting because before best
  better between bowled bowler bowlers bowling bowls catch caught chase clean compare could
  crease current death delivery detail dismissed does doing economy extras fall fallen first
  five four fours from good great hardest hattrick highest hits home innings into just keeper
  last latest leading losing lowest made make many match middle more most much need needed
  never next nobody number over overs partnership pitch played player players playing please
  powerplay previous price rate really recent required result right run runs score scored
  scorer scores second should single sixes sofar spell stand start still stop strike striker
  stumped stumps summary target team teams tell than that their them then there these they
  thing third this those three today toss total under until wanted wicket wickets will winning
  with worst would yesterday your`.split(/\s+/),
);

/** Words that stand where a name could, as in "did anyone score a fifty". */
const STAND_INS = new Set(
  `all already also any anybody anyone batsman batsmen both currently each either even ever every
  everybody everyone fans her him his innings its keeper never not number one ones only opener
  openers order our pair she side sides somebody someone tail team that the their they this top who
  whole yet you your`.split(/\s+/),
);

/** With only these around a name, a fan simply wants to know how somebody is doing. */
const SMALL_WORDS = new Set(
  `a about against all an and any are at been being between can compare could did do does doing
  done far for full get getting give go going good happened has have he her him his how i in is it
  like many match me more much name now of on or out please right see she show so something still
  tell than that the their them there they this to today track up update us v versus vs was we
  well were what who with would you
  aaj abhi aur bare batao hai hain ho hua ka kaisa kaise kaisi kar ke ki kiya ko kya mein naam ne
  par raha rahe rahi tha unka uska`.split(/\s+/),
);

export const isOrdinaryWord = (word: string) => ORDINARY_WORDS.has(word) || STAND_INS.has(word);

export const normalise = (text: string) =>
  text
    .normalize('NFKC')
    .toLowerCase()
    .replace(/['’`]s\b/g, '')
    .replace(/(\d)\.(\d)/g, '$1_$2')
    .replace(/[^\p{L}\p{M}\p{N}_]+/gu, ' ')
    .replace(/_/g, '.')
    .trim();

/** Hindi in English letters, spelled in all the usual ways, and what the topics call it. */
const IN_ENGLISH: [RegExp, string][] = [
  [/\bsabse (?:zyada|ziyada|jyada|jada)\b/g, 'most'],
  [/\bsabse kam\b/g, 'fewest'],
  [/\bsabse (?:bad|lamb)[aei]\b/g, 'biggest'],
  [/\bsabse m[aeh]+ng[aei]\b/g, 'most expensive'],
  [/\bsabse sast[aei]\b/g, 'cheapest'],
  [/\bsabse kanjoos\b/g, 'most economical'],
  [/\bsabse acc?h+[aei]\b/g, 'best'],
  [/\b(?:sabse )?p[ae]hl[aei] kaun\b/g, 'who first'],
  [/\b(?:sabse )?p[ae]hl[aei]\b/g, 'first'],
  [/\bd(?:u|oo)sr[aei]\b/g, 'second'],
  [/\bt(?:i|ee)sr[aei]\b/g, 'third'],
  [/\b(?:aa?kh[ia]?ri|pich+l[aei])\b/g, 'last'],
  // "Is over me kitne run aaye", but not "the match is over".
  [/\bis over(?= (?:me|mein|main|ka|ke|ki|kitn[aei])\b)/g, 'this over'],
  [/\bch+ak+a\b/g, 'six'],
  [/\bch+ak+e\b/g, 'sixes'],
  [/\bchauk+a\b/g, 'four'],
  [/\bchauk+e\b/g, 'fours'],
  [/\bgendbaa?[zj]i\b/g, 'bowling'],
  [/\bgendbaa?[zj]\b/g, 'bowler'],
  [/\bball?ebaa?[zj]i\b/g, 'batting'],
  [/\bball?ebaa?[zj]\b/g, 'batter'],
  [/\bsaa?jh[ae]daa?ri\b/g, 'partnership'],
  [/\bpaa?ri\b/g, 'innings'],
];

/** The words of a fan, the way the topics know them. */
const read = (message: string) =>
  IN_ENGLISH.reduce((text, [hindi, english]) => text.replace(hindi, english), normalise(message));

/** Edits needed to turn one word into the other, or `limit + 1` as soon as it is hopeless. */
function distance(a: string, b: string, limit: number): number {
  if (Math.abs(a.length - b.length) > limit) return limit + 1;
  let previous = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      const change = a[i - 1] === b[j - 1] ? 0 : 1;
      row.push(Math.min(row[j - 1]! + 1, previous[j]! + 1, previous[j - 1]! + change));
    }
    if (Math.min(...row) > limit) return limit + 1;
    previous = row;
  }
  return previous.at(-1)!;
}

const typosAllowed = (word: string) => (word.length < 5 ? 0 : word.length < 8 ? 1 : 2);

/** Everything a team may be called, in lower case. */
const labelsOf = ({ code, name, city }: FixtureTeam): string[] =>
  [code, name, city, name.split(' ').at(-1)!, ...teamNicknames(code)].map((l) => l.toLowerCase());

/** Finds players and teams in free text, including small spelling mistakes and speech errors. */
export class Names {
  private readonly players: { name: string; parts: string[] }[];

  private readonly teams: readonly FixtureTeam[];

  /** Knows both sides of a match, and more players than those if a list of them is given. */
  constructor({ teams }: { teams: readonly FixtureTeam[] }, others: string[] = []) {
    this.teams = teams;
    this.players = [...new Set([...teams.flatMap((team) => team.lineup), ...others])].map(
      (name) => ({ name, parts: [...normalise(name).split(' '), ...nicknamesOf(name)] }),
    );
  }

  get all(): string[] {
    return [...this.players.map((p) => p.name), ...this.teams.map((t) => t.name)];
  }

  isPlayer(name: string): boolean {
    return this.players.some((p) => p.name === name);
  }

  /** Undefined for somebody who is not in this match. */
  teamOf(player: string): FixtureTeam | undefined {
    return this.teams.find((team) => team.lineup.includes(player));
  }

  /** In the order they are mentioned. Turn `typos` off for text that was not typed by a person. */
  playersIn(text: string, typos = true): string[] {
    const words = normalise(text).split(' ');
    const found = new Map<string, number>();
    words.forEach((word, at) => {
      const matches = this.playersCalled(word, typos);
      // "Arjun" may fit two players. A second name in the question settles it.
      const nextTo = [words[at - 1], words[at + 1]];
      const sure = matches.filter((p) =>
        p.parts.some((part) => part !== word && nextTo.includes(part)),
      );
      // "Who will win?" is not about Will Jacks.
      const likely = ORDINARY_WORDS.has(word) ? [] : matches;
      for (const { name } of sure.length > 0 ? sure : likely) {
        if (!found.has(name)) found.set(name, at);
      }
    });
    return [...found].sort((a, b) => a[1] - b[1]).map(([name]) => name);
  }

  private playersCalled(word: string, typos: boolean) {
    if (word.length < 3) return [];
    const exact = this.players.filter((p) => p.parts.includes(word));
    return exact.length > 0 || !typos ? exact : this.closest(word);
  }

  private closest(word: string) {
    const limit = typosAllowed(word);
    if (limit === 0 || ORDINARY_WORDS.has(word)) return [];
    return this.players.filter((p) =>
      p.parts.some((part) => part.length >= 5 && distance(word, part, limit) <= limit),
    );
  }

  /** What a question says besides the names in it. */
  wordsAround(text: string): string[] {
    const teams = this.teams.flatMap(labelsOf).flatMap((label) => label.split(' '));
    const found = this.playersIn(text);
    // Small parts too, such as the "de" in "Quinton de Kock".
    const names = this.players.filter((p) => found.includes(p.name)).flatMap((p) => p.parts);
    const known = new Set([...teams, ...names]);
    const isTypo = (word: string) =>
      !ORDINARY_WORDS.has(word) && this.playersCalled(word, true).length > 0;
    return normalise(text)
      .split(' ')
      .filter((word) => !known.has(word) && !isTypo(word));
  }

  teamsIn(text: string): FixtureTeam[] {
    const words = ` ${normalise(text)} `;
    return this.teams.filter((team) =>
      labelsOf(team).some((label) => words.includes(` ${label} `)),
    );
  }
}

function overIn(text: string): number | null {
  const numbered =
    /\bover (?:number |no )?(\d{1,2})\b/.exec(text) ??
    /\b(\d{1,2})(?:st|nd|rd|th) over\b/.exec(text);
  if (numbered) return Number(numbered[1]) - 1;

  const worded = new RegExp(`\\b(${NUMBER_WORDS.join('|')}) over\\b`).exec(text);
  return worded ? NUMBER_WORDS.indexOf(worded[1]!) : null;
}

function ballIn(text: string): { over: number; ball: number } | null {
  const label = /\b(\d{1,2})\.([1-6])\b/.exec(text);
  return label && { over: Number(label[1]), ball: Number(label[2]) };
}

function inningsIn(text: string): InningsNumber | null {
  if (/\b(first|1st) (innings|half)\b/.test(text)) return 1;
  if (/\b(second|2nd) (innings|half)\b/.test(text)) return 2;
  return null;
}

/** "He" is always one player. */
const HE = /\b(he|him|his|she|her|hers|that (player|batter|bowler|guy)|usne|uska|uski)\b/;
/** "They" is a side, unless the question is about something only a player has. */
const THEY = /\b(they|them|their|unka|unki|unhone)\b/;
const ONLY_A_PLAYER_HAS =
  /\b(strike rate|econom\w*|figures|spell|faced|(get|got|gotten|getting) out|dismiss\w*)\b/;
const THAT_OVER = /\bthat over\b/;
const CARRIES_ON = /^(and|what about|how about|aur)\b|\bthe same\b/;

/** With one of these words, a question is about the match, whoever came up last. */
const ABOUT_THE_MATCH =
  /\b(who|which|best|worst|top|most|least|highest|lowest|biggest|win|wins|winning|won|needs?|needed|requir\w*|target|chas\w*|total|run ?rate|extras?|toss|venue|innings|match|game|teams?|sides?|partnerships?|power ?play|bowlers?|batters?|keepers?|left|in hand|remaining|fallen)\b/;

/** "And the cheapest?" A question made of nothing but these leans on the one before it. */
const LEANING_WORDS = new Set(
  `and what about how aur the a an one ones for in of is was who which then now most least best
  worst top highest lowest biggest smallest cheapest expensive economical quietest second third
  first 2nd 3rd 1st innings half other next previous before last latest over same too
  also`.split(/\s+/),
);
const EXTREMES =
  /\b(most |least )?(expensive|economical|cheapest|quietest|biggest|smallest|highest|lowest|best|worst)\b/g;
const RANKING =
  /\b(most|least|best|worst|top|leading|highest|lowest|biggest|smallest|cheapest|fastest|sabse)\b/;
const PLACE = /\b(second|2nd|third|3rd)\b(?! (innings|half))/;

type Subject = Pick<Question, 'players' | 'teams'>;
const NOBODY: Subject = { players: [], teams: [] };

const namedIn = (message: string, names: Names): Subject => ({
  players: names.playersIn(message),
  teams: names.teamsIn(message),
});

/** Whom the conversation was about, newest first. What a fan asked about counts before our answer. */
function subjectsOf(history: Exchange[], names: Names): Subject[] {
  return history
    .flatMap(({ role, content }, i): Subject[] => {
      if (role === 'assistant') return [];
      const reply = history[i + 1]?.content ?? '';
      return [namedIn(reply, names), parseQuestion(content, names, history.slice(0, i))];
    })
    .reverse();
}

/** Works out who "he" or "they" is. */
function whoIsMeant(text: string, names: Names, history: Exchange[]): Subject {
  const aSide = THEY.test(text) && !ONLY_A_PLAYER_HAS.test(text);
  const aPlayer = HE.test(text) || (THEY.test(text) && !aSide);
  // "And the best bowler?" stands on its own. "Who is their best bowler?" does not.
  if (!aPlayer && !aSide && ABOUT_THE_MATCH.test(text)) return NOBODY;
  for (const { players, teams } of subjectsOf(history, names)) {
    if (teams.length > 0 && !aPlayer) return teams.length === 1 ? { ...NOBODY, teams } : NOBODY;
    if (players.length > 0 && !aSide) return { ...NOBODY, players: players.slice(0, 1) };
  }
  return NOBODY;
}

/** "And the next one?" after a question about an over. */
function stepFrom(over: number, text: string): Pick<Question, 'over' | 'text'> | null {
  if (/\bnext\b/.test(text)) return { over: over + 1, text: 'that over' };
  if (/\b(previous|before)\b/.test(text)) return { over: Math.max(0, over - 1), text: 'that over' };
  return /\b(last|latest)\b/.test(text) ? { over: null, text: 'last over' } : null;
}

/** Completes "and the cheapest?" with the question it leans on. Null when it stands on its own. */
function completed(text: string, names: Names, history: Exchange[]): Question | null {
  const leans = CARRIES_ON.test(text) && text.split(' ').every((word) => LEANING_WORDS.has(word));
  if (!leans) return null;
  // "And who is second?" continues the last ranking, even if something else was asked in between.
  const comparing = text.search(EXTREMES) >= 0 || PLACE.test(text);
  const lastAsked = (about?: RegExp) =>
    history.findLastIndex((m) => m.role === 'user' && (about?.test(read(m.content)) ?? true));
  const ranking = comparing ? lastAsked(RANKING) : -1;
  const at = ranking >= 0 ? ranking : lastAsked();
  if (at < 0) return null;

  const before = parseQuestion(history[at]!.content, names, history.slice(0, at));
  const step = before.over !== null && stepFrom(before.over, text);
  if (step) return { ...before, ...step, ball: null, isFollowUp: true };
  // After a question about the first innings, "and the second?" is about the second innings.
  const now = before.innings ? text.replace(/\b(first|1st|second|2nd)$/, '$1 innings') : text;
  // After "the cheapest over", "and the most expensive?" is about the opposite, not about both.
  const kept = now.search(EXTREMES) >= 0 ? before.text.replace(EXTREMES, '') : before.text;
  const innings = inningsIn(now) ?? before.innings;
  return { ...before, text: `${kept} ${now}`, innings, isFollowUp: true };
}

/** What else the topics listen to. */
const CRICKET_WORDS = `ball batted boundaries boundary bowl came catches centuries century conceded
  dot dots duck ducks face faced fell fewest fifties fifty figures gave given gone got hat hit
  hundred left lost maiden maidens man no non opened outs six slowest taken took trick tricks when
  where whom wide wides win won
  aaye bana banaye bane diye gaya gira gire hue hui kab kaun kis kiska kiski kisne kitna kitne kitni
  lage liya liye maara maare mara mare sa sabse sabhi thi wala zyada`.split(/\s+/);

const KNOWN_WORDS = new Set([
  ...ORDINARY_WORDS,
  ...STAND_INS,
  ...SMALL_WORDS,
  ...LEANING_WORDS,
  ...NUMBER_WORDS,
  ...CRICKET_WORDS,
]);
const WANTS_A_GUESS = /\b(will|would|could|should)\b/;

/** `history` holds the conversation so far, oldest first. It shows who, or which over, is meant. */
export function parseQuestion(raw: string, names: Names, history: Exchange[] = []): Question {
  const text = read(raw);
  const whole = completed(text, names, history);
  if (whole) return whole;

  const isFollowUp = [HE, THEY, THAT_OVER, CARRIES_ON].some((words) => words.test(text));
  let subject = namedIn(text, names);
  const exactBall = ballIn(text);
  let over = exactBall?.over ?? overIn(text);

  if (subject.players.length === 0 && subject.teams.length === 0 && isFollowUp) {
    const about =
      over === null &&
      THAT_OVER.test(text) &&
      history.findLast(({ content }) => overIn(read(content)) !== null)?.content;
    if (about) {
      over = overIn(read(about));
      subject = { ...NOBODY, teams: names.teamsIn(about) };
    } else {
      subject = whoIsMeant(text, names, history);
    }
  }
  const ball = exactBall?.ball ?? null;
  const words = names.wordsAround(text);
  const isGeneral = words.every((word) => SMALL_WORDS.has(word));
  const isPlain =
    !WANTS_A_GUESS.test(text) && words.every((word) => KNOWN_WORDS.has(word) || /^\d/.test(word));
  return { text, ...subject, innings: inningsIn(text), over, ball, isFollowUp, isGeneral, isPlain };
}
