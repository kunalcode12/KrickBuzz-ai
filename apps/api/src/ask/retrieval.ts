import { surname, type AnswerCard } from '@krikbuzz/shared';
import { CLASSICS } from '../classics';
import { battersByRuns, bowlersByWickets } from '../matches/stats';
import type { Fact, MatchFacts } from './facts';
import {
  isOrdinaryWord,
  normalise,
  parseQuestion,
  type Exchange,
  type Names,
  type Question,
} from './question';
import { realStory } from './real-story';
import { TOPICS } from './topics';
import { bestBowler } from './topics/bowling';
import { thatOver } from './topics/overs';
import { topScorer } from './topics/players';
import { partnerships } from './topics/wickets';

const MAX_TOPICS = 3;
const MAX_FACTS = 60;

/** Everything needed to answer a question, with or without a model. */
export interface Retrieval {
  question: Question;
  /** What we are doing, in words a fan understands. */
  steps: string[];
  facts: Fact[];
  /** Worked out from the numbers alone, for when no model can write one. */
  answer: string;
  card: AnswerCard | null;
  mustName: string[];
  /** False when only a model can tell whether the facts hold the answer. */
  recognised: boolean;
  /** The data cannot answer this, so no model is asked. */
  refused: boolean;
}

export const REFUSAL =
  'That is not in this match’s data, so I won’t guess. Ask me about the score, a player, an over, a partnership or the chase.';

/** For the part of a longer question that the data cannot answer. */
const THE_REST = 'The rest is not in this match’s data, so I won’t guess.';

const anyOf = (...words: string[]) => new RegExp(`\\b(${words.join('|')})\\b`);

const FAMOUS_PLAYERS = [...new Set(CLASSICS.flatMap((classic) => classic.stars))]
  .map((name) => surname(name).toLowerCase())
  // "A broad smile" is not about Stuart Broad.
  .filter((name) => name !== 'broad');

/** Teams, players and tournaments. Whoever plays in this match is taken out of the text before. */
const OTHER_CRICKET = anyOf(
  'india|australia|england|pakistan|new zealand|south africa|sri lanka|bangladesh|afghanistan',
  'west indies|zimbabwe|ireland|csk|rcb|kkr|srh|lsg|pbks|mumbai|chennai|kolkata|bengaluru|bangalore',
  'hyderabad|rajasthan|punjab|gujarat|lucknow|delhi',
  'ipl|wpl|psl|bbl|ranji|world cup|asia cup|champions trophy|ashes',
  'virat|tendulkar|sachin|jadeja|hardik|gavaskar|dravid|lara|ponting|sangakkara',
  ...FAMOUS_PLAYERS,
  'in the world|of all time|goat',
);

const NOT_RECORDED = anyOf(
  // Around the match
  'weather|rain\\w*|temperature|humid\\w*|pitch|crowd|attendance|tickets?|tv channel',
  'where (can|do|should) i|umpires?|commentators?|sponsor\\w*|drs|reviews?|super over',
  'bowling speed|how fast|fastest ball|kmph|kph|how far (did|was)|met(er|re)s?',
  '(man|player) of the match|mvp',
  // About the people in it
  'captains?|skippers?|coach\\w*|injur\\w*|age|umar|old is|how old|how tall|height|born|birthday',
  'religio\\w*|dharm|mazhab|caste|politic\\w*',
  'countr(y|ies)|married|wife|husband|girlfriend|salary|money|earn\\w*|price|net worth',
  // From other matches
  'career|debut|rankings?|average(?!.* (over|rate))|t20s|odis?|head to head|yesterday|tomorrow',
  'season|series|tournament|how many (matches|games|titles|trophies)',
  '(last|previous|next|other) (match|game|fifty|hundred|century)',
);

/** "What is a no-ball?" asks about the game of cricket, not about this match. */
const ABOUT_THE_RULES =
  /^what( is|s) an? |\bwhat does .* mean\b|\b(meaning|definition|rules?|laws?)\b/;

/** "how many runs did john smith score": a person who is in neither line-up. */
const PERSON =
  /\b(?:did|has|does|is|was|about|will|can) (\p{L}{3,}(?: \p{L}{3,})?) (?:scor\w*|hit|ma[dk]e|tak\w+|took|bowl\w*|g[eo]t|out|doing|play\w*|bat\w*|done)\b/u;

function namesStranger(q: Question): boolean {
  if (q.players.length > 0 || q.teams.length > 0) return false;
  const person = PERSON.exec(q.text)?.[1];
  return person !== undefined && !person.split(' ').some(isOrdinaryWord);
}

const GREETING = /^(hi+|hello|hey+|namaste|yo|good (morning|afternoon|evening))( there)?$/;
const THANKS = /^(ok |okay |great |cool )?(thanks|thank you|thx|shukriya|dhanyavaad)\b/;
const ABOUT_ITSELF =
  /^(help|(who|what) are you|are you (an? )?(ai|bot|robot|human|real)( person)?|what can (you do|i ask)|how do you work)$/;

function smallTalk(text: string): string | null {
  if (GREETING.test(text)) {
    return 'Hi! Ask me anything about this match: the score, a player, an over or the chase.';
  }
  if (ABOUT_ITSELF.test(text)) {
    return 'I answer questions about this match, straight from its live scorecard. Try the score, a player, an over or the chase.';
  }
  return THANKS.test(text) ? 'Any time. What else would you like to know?' : null;
}

/** For replies that need neither facts nor a model. */
const ready = (question: Question, answer: string, refused: boolean): Retrieval => ({
  question,
  steps: ['Checking the match data'],
  facts: [],
  answer,
  card: null,
  mustName: [],
  recognised: true,
  refused,
});

/** What most questions are about. */
const USUAL_TOPICS = [topScorer, bestBowler, partnerships, thatOver];

/**
 * When no topic fits, the model gets the whole scorecard and decides whether it holds the answer.
 * The usual answers come first, worked out: a model that searches a long list may pick a wrong line.
 */
function wholeScorecard(m: MatchFacts, q: Question): Fact[] {
  const latestFirst = [...m.state.innings].reverse();
  const usual = [
    ...USUAL_TOPICS.map((topic) => topic.find(m, q)),
    // The topic itself only speaks of the pair that is batting now.
    partnerships.find(m, { ...q, text: 'biggest' }),
  ].flatMap((finding) => {
    if (!finding?.answer || finding.facts.length === 0) return [];
    return [{ about: finding.mustName ?? [], text: finding.answer }];
  });
  return [
    ...m.atTheCrease(),
    ...m.latestWicket(),
    ...usual,
    ...m.state.innings.flatMap((innings) => m.order(innings)),
    m.toss(),
    m.venue(),
    ...latestFirst.flatMap((innings) => [
      ...battersByRuns(innings).map((b) => m.batter(b)),
      ...bowlersByWickets(innings).map((b) => m.bowler(b)),
      m.extras(innings),
      m.boundaries(innings),
    ]),
  ];
}

const unique = (facts: Fact[]) => [...new Map(facts.map((f) => [f.text, f])).values()];

const MAX_PARTS = 3;
const NEXT_PART =
  /[?!]+\s+|[\s,]+(?:and|but|aur)\s+(?=(?:what|how|who|whom|which|when|where|is|was|are|were|did|does|do|has|have|can)\b)/i;
/** The first half of "how many fours and how many sixes has he hit" is no question yet. */
const UNFINISHED = /^(how many|how much|kitn[ae]) \S+$|^\S+$/i;

/** "Who is the top scorer, and what is his strike rate?" asks two things. */
function partsOf(raw: string): string[] {
  const parts = raw.trim().split(NEXT_PART).filter(Boolean);
  return parts.some((part) => UNFINISHED.test(part)) ? [raw] : parts.slice(0, MAX_PARTS);
}

/** Finds the facts for a question. `history` holds the conversation so far, oldest first. */
export function retrieve(
  raw: string,
  match: MatchFacts,
  names: Names,
  history: Exchange[] = [],
): Retrieval {
  // The second part may lean on the answer to the first, just like in a conversation.
  const talk = [...history];
  const found = partsOf(raw).map((part) => {
    const one = lookUp(part, match, names, talk);
    talk.push({ role: 'user', content: part }, { role: 'assistant', content: one.answer });
    return one;
  });
  const [first] = found;
  if (found.length === 1) return first!;

  const answers = new Set(found.map(({ answer }) => answer));
  if (answers.size > 1 && answers.delete(REFUSAL)) answers.add(THE_REST);
  return {
    question: {
      ...first!.question,
      text: normalise(raw),
      isPlain: found.every(({ question }) => question.isPlain),
    },
    steps: [...new Set(found.flatMap(({ steps }) => steps))],
    facts: unique(found.flatMap(({ facts }) => facts)).slice(0, MAX_FACTS),
    answer: [...answers].join(' '),
    card: found.find(({ card }) => card)?.card ?? null,
    mustName: found.flatMap(({ mustName }) => mustName),
    recognised: found.every(({ recognised }) => recognised),
    refused: found.some(({ refused }) => refused),
  };
}

function lookUp(raw: string, match: MatchFacts, names: Names, history: Exchange[]): Retrieval {
  const question = parseQuestion(raw, names, history);
  const { text } = question;
  const story = realStory(text, match.state.fixture);
  if (story) return ready(question, story, false);
  // Without the names in it, "how did Umar Gul bowl" does not look like a question about "umar",
  // which is Hindi for age.
  const around = names.wordsAround(raw).join(' ');
  const outside =
    ABOUT_THE_RULES.test(text) || [OTHER_CRICKET, NOT_RECORDED].some((words) => words.test(around));
  if (outside || namesStranger(question)) return ready(question, REFUSAL, true);
  const reply = smallTalk(text);
  if (reply) return ready(question, reply, false);

  // Once a match is over, "the best bowler so far" is simply the best bowler.
  const inTense = (answer: string) =>
    match.state.result ? answer.replaceAll(' so far', '') : answer;
  const steps: string[] = [];
  const facts: Fact[] = [];
  const findings = TOPICS.filter((topic) => topic.matches(question))
    .slice(0, MAX_TOPICS)
    .flatMap((topic) => {
      const finding = topic.find(match, question);
      if (!finding) return [];
      const answer = finding.answer && inTense(finding.answer);
      steps.push(topic.step);
      // The computed answer comes first, so the model never has to pick the maximum of a list.
      if (answer) facts.push({ about: finding.mustName ?? [], text: answer });
      facts.push(...finding.facts);
      return [{ ...finding, answer }];
    });

  // "Is Brar on strike?" is not about his score, but another topic knows.
  const main = findings.find(({ answer }) => answer) ?? findings[0];
  if (!main) {
    steps.push('Reading the full scorecard');
    facts.push(...wholeScorecard(match, question));
  }
  return {
    question,
    steps: [...new Set(steps)],
    facts: unique([...match.situation(), ...facts]).slice(0, MAX_FACTS),
    answer: main?.answer ?? REFUSAL,
    card: main?.card ?? null,
    mustName: main?.mustName ?? [],
    recognised: Boolean(main?.answer),
    refused: main?.refused ?? false,
  };
}
