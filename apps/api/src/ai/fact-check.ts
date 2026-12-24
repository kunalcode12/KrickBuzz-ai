import type { Fact } from '../ask/facts';
import { isOrdinaryWord, type Names } from '../ask/question';
import { inventedNumbers } from './grounding';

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

const WAYS_OUT = ['caught', 'stumped', 'lbw', 'run out', 'hit wicket'];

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
    // "He has also hit five fours" is still about the player from the sentence before.
    if (players.length > 0) this.subjects = players;
    for (const name of [...players, ...this.names.teamsIn(sentence).map((t) => t.name)]) {
      this.named.add(name);
    }

    const sources = this.factsForSubjects().map((f) => f.text);
    const invented = inventedNumbers(sentence, sources);
    if (invented.length > 0) return `numbers without a source: ${invented.join(', ')}`;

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

  private unknownNameIn(sentence: string): string | undefined {
    const isUnknown = (word: string) => !this.knownWords.has(word) && !PLAIN_WORDS.has(word);
    const opening = OPENS_LIKE_A_NAME.exec(sentence)?.[1];
    if (opening && isUnknown(opening) && !isOrdinaryWord(opening.toLowerCase())) return opening;
    const words = sentence.match(/(?<=\p{L}+[ ,]+)\p{Lu}\p{Ll}{3,}/gu) ?? [];
    return words.find(isUnknown);
  }
}
