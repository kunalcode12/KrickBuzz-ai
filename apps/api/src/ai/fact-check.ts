import type { Fact } from '../ask/facts';
import { isOrdinaryWord, type Names } from '../ask/question';
import { allowedNumbers, inventedNumbers, numbersIn } from './grounding';

/** Capitalised words a sentence may use without them being a name we have to know. */
const PLAIN_WORDS = new Set([
  'Over',
  'Overs',
  'Innings',
  'Powerplay',
  'Wicket',
  'Not',
  'Yes',
  'The',
  'Here',
  'Another',
  'Nothing',
]);

/** Every sentence opens with a capital, so its first word only counts as a name if it acts like one. */
const OPENS_LIKE_A_NAME =
  /^(\p{Lu}\p{Ll}{2,})(?:['’]s| (?:is|was|has|had|hit|scored|made|took|bowled|leads|needs))\b/u;

const STARTS_WITH_HE = /^\W*(?:(?:and|but|then|so) )?(?:he|his|she|her)\b/i;

const WAYS_OUT = ['caught', 'stumped', 'lbw', 'run out', 'hit wicket'];

/** What a team has in a fact: "India are 140/4", "were 133/4". A bowler's "with 3/24" is his own. */
const TEAM_TOTAL = /\b(?:are|were|on|at) (\d+)(?:\/\d+| all out)/g;

/**
 * A total in an answer that nobody can take for the runs of one player: "81/4", "81 runs for 4
 * wickets", "the score was 81", "India were 81", and "4 wickets for 81" in Hindi.
 */
const CLEARLY_A_TOTAL = new RegExp(
  [
    '\\p{Nd}+(?:/|(?: runs)? for (?:the loss of )?)\\p{Nd}+',
    '\\p{Nd}+ all out',
    '\\b(?:were|(?:score|total) (?:was|is|stood))(?: on| at)? \\p{Nd}+',
    '\\p{Nd}+ (?:विकेट|रन) पर \\p{Nd}+',
  ].join('|'),
  'gu',
);

/**
 * "Khan bowled over 3 for Kochi": whether he did not, and the words that may name the team. A comma
 * or an "and" ends the thought, as in "he took a wicket, a blow for Kochi".
 */
const PLAYED_FOR =
  /(\bnot |\bnever |n['’]t )?\b(?:bat|bowl|play|open|scor|took|tak|hit)\w*(?:(?! (?:and|but|which|that|when|while|as) )[^,;:.!?]|\.\d){0,40}? for (?:the )?((?:\p{L}+[ -]?){1,3})/giu;

/** Models know a lot about real players. None of it belongs into an answer about this match. */
const FROM_ELSEWHERE =
  /\b(captain\w*|skipper|career|legend\w*|record\w*|veteran|former|retire\w*|season|trophy|titles?|debut|ranked|world cup|ipl)\b/i;

/**
 * Reads what a model wrote sentence by sentence, before any fan sees it. A number is only accepted
 * if it belongs to whoever the sentence is about: another player's 45 does not count as his 45.
 */
export class FactCheck {
  private subjects: string[];
  private readonly knownWords: Set<string>;
  private readonly named = new Set<string>();

  constructor(
    private readonly facts: Fact[],
    private readonly names: Names,
    /** A right answer names every one of these. Empty when there is no single right answer. */
    private readonly mustName: string[] = [],
    /** The players the question was about, so "He has 40" is clear without a name. */
    private readonly askedAbout: string[] = [],
    /** Words that give away knowledge from outside, unless a fact uses them too. */
    private readonly fromElsewhere = FROM_ELSEWHERE,
  ) {
    this.subjects = askedAbout;
    const text = [...facts.map((f) => f.text), ...names.all].join(' ');
    this.knownWords = new Set(text.match(/\p{L}+/gu));
  }

  /** Returns why a sentence is refused, or null when everything in it is backed by a fact. */
  problemWith(sentence: string): string | null {
    const players = this.names.playersIn(sentence, false);
    const teams = this.names.teamsIn(sentence).map((team) => team.name);
    // "He has also hit five fours" is still about the player from the sentence before, and "He was
    // caught by Brar" is about both.
    if (players.length > 0) {
      this.subjects = STARTS_WITH_HE.test(sentence) ? [...this.subjects, ...players] : players;
    }
    for (const name of [...players, ...teams]) this.named.add(name);

    const sources = this.factsForSubjects().map((f) => f.text);
    const invented = inventedNumbers(sentence, sources);
    if (invented.length > 0) return `numbers without a source: ${invented.join(', ')}`;

    const isAboutTheTeam = players.length === 0 && teams.length > 0;
    const total = isAboutTheTeam ? undefined : this.teamTotalIn(sentence);
    if (total !== undefined) return `the team had ${total}, not the player`;

    const wrongSide = this.wrongSideIn(sentence);
    if (wrongSide) return wrongSide;

    const says = (text: string, words: string) => text.toLowerCase().includes(words);
    const wayOut = WAYS_OUT.find((w) => says(sentence, w) && !sources.some((s) => says(s, w)));
    if (wayOut) return `nobody was ${wayOut}`;

    const elsewhere = this.fromElsewhere.exec(sentence)?.[0];
    if (elsewhere && !sources.some((s) => says(s, elsewhere.toLowerCase()))) {
      return `not from this match: ${elsewhere}`;
    }

    const stranger = this.unknownNameIn(sentence);
    return stranger ? `unknown name: ${stranger}` : null;
  }

  /** The answer to "who is the top scorer?" has to name the actual one, or both if two are level. */
  get isOnTopic(): boolean {
    const namesAPlayer = [...this.named].some((name) => this.names.isPlayer(name));
    const right = namesAPlayer ? this.named : new Set([...this.named, ...this.askedAbout]);
    return this.mustName.every((name) => right.has(name));
  }

  /** Leaves out facts that are only about players the sentence does not mention. */
  private factsForSubjects(): Fact[] {
    if (this.subjects.length === 0) return this.facts;
    return this.facts.filter(
      ({ about }) =>
        about.some((name) => this.subjects.includes(name)) ||
        !about.some((name) => this.names.isPlayer(name)),
    );
  }

  /**
   * "He was out for 133" is wrong when the team had 133 by then, although 133 is in the facts. In a
   * sentence about a player a total has to look like one, as in "133/4".
   */
  private teamTotalIn(sentence: string): number | undefined {
    if (this.subjects.length === 0) return undefined;
    const totals = new Set(
      this.facts.flatMap(({ text }) => [...text.matchAll(TEAM_TOTAL)].map((m) => Number(m[1]))),
    );
    const own = allowedNumbers(
      this.facts
        .filter(({ about }) => !about.length || about.some((name) => this.subjects.includes(name)))
        .map(({ text }) => text.replace(TEAM_TOTAL, '')),
    );
    const numbers = numbersIn(sentence.replace(CLEARLY_A_TOTAL, ''));
    return numbers.find((n) => totals.has(n) && !own.has(n));
  }

  /** An over belongs to the batting side, so a model may think that its bowler does too. */
  private wrongSideIn(sentence: string): string | undefined {
    // Real players change teams. With the record books among the facts, this may be about the past.
    if (this.facts.some(({ text }) => FROM_ELSEWHERE.test(text))) return undefined;
    for (const match of sentence.matchAll(PLAYED_FOR)) {
      const [words, denied, ending] = match;
      const [team, another] = this.names.teamsIn(ending!);
      if (denied || !team || another) continue;
      const before = sentence.slice(0, match.index + words.length - ending!.length);
      const named = this.names.playersIn(before, false);
      const players = (named.length > 0 ? named : this.subjects).filter((name) =>
        this.names.teamOf(name),
      );
      const isRight = players.some((name) => this.names.teamOf(name) === team);
      if (players.length > 0 && !isRight) return `${players[0]} does not play for ${team.name}`;
    }
    return undefined;
  }

  private unknownNameIn(sentence: string): string | undefined {
    const isUnknown = (word: string) => !this.knownWords.has(word) && !PLAIN_WORDS.has(word);
    const opening = OPENS_LIKE_A_NAME.exec(sentence)?.[1];
    if (opening && isUnknown(opening) && !isOrdinaryWord(opening.toLowerCase())) return opening;
    const words = sentence.match(/(?<=\p{L}+[ ,]+)\p{Lu}\p{Ll}{3,}/gu) ?? [];
    return words.find(isUnknown);
  }
}
