import {
  FROM_SCORECARD,
  type AskEvent,
  type AskResponse,
  type SavedMessage,
} from '@krikbuzz/shared';
import { and, desc, eq } from 'drizzle-orm';
import { FactCheck } from '../ai/fact-check';
import type { AiGateway } from '../ai/gateway';
import type { Database } from '../db/client';
import { askMessages } from '../db/schema';
import { tooMany } from '../lib/errors';
import type { Logger } from '../lib/logger';
import { LruCache } from '../lib/lru';
import type { RateLimiter } from '../lib/rate-limit';
import type { LiveMatch } from '../matches/live-match';
import { MatchFacts } from './facts';
import { buildPrompt, NOT_IN_DATA } from './prompt';
import { Names, normalise, type Exchange } from './question';
import { REFUSAL, retrieve, type Retrieval } from './retrieval';

const QUESTIONS = 10;
const WINDOW_MS = 60_000;
const REMEMBERED = 6;
const HISTORY_SHOWN = 40;

const NOT_KNOWN: AskResponse = {
  answer: REFUSAL,
  refused: true,
  card: null,
  answeredBy: FROM_SCORECARD,
};

interface Options {
  db: Database;
  match: LiveMatch;
  ai: AiGateway;
  limiter: RateLimiter;
  log: Logger;
}

/** Splits finished sentences off the front of a text that is still growing. */
function cutSentences(text: string): [sentences: string[], rest: string] {
  const sentences: string[] = [];
  let rest = text;
  // A full stop only ends a sentence when a space follows, so "8.4" stays in one piece.
  for (let end = rest.search(/[.!?।]\s|\n/); end !== -1; end = rest.search(/[.!?।]\s|\n/)) {
    sentences.push(rest.slice(0, end + 2));
    rest = rest.slice(end + 2);
  }
  return [sentences, rest];
}

export class AskService {
  /** When a hundred fans tap the same suggestion after the same ball, one answer serves them all. */
  private readonly answers = new LruCache<string, AskResponse>(300);

  constructor(private readonly options: Options) {}

  /** Throws when a fan asks too often. Call it before the response starts. */
  async admit(userId: string): Promise<void> {
    const verdict = await this.options.limiter.hit(`ask:${userId}`, QUESTIONS, WINDOW_MS);
    if (verdict.allowed) return;
    const seconds = Math.ceil(verdict.retryAfterMs / 1000);
    throw tooMany(`That is a lot of questions. Try again in ${seconds}s.`, verdict.retryAfterMs);
  }

  /** The whole answer at once, for clients that do not stream. */
  async answer(userId: string, question: string): Promise<AskResponse> {
    for await (const event of this.stream(userId, question)) {
      if (event.type === 'done') {
        const { answer, refused, card, answeredBy } = event;
        return { answer, refused, card, answeredBy };
      }
    }
    throw new Error('The answer ended early');
  }

  async *stream(userId: string, question: string): AsyncGenerator<AskEvent> {
    const { match } = this.options;
    const { fixture } = match.state;
    const history = await this.recent(userId, fixture.number);
    const names = new Names(fixture);
    const found = retrieve(question, new MatchFacts(match.state, match.balls), names, history);
    for (const label of found.steps) yield { type: 'step', label };

    const key = `${match.lastSeq}:${normalise(question)}`;
    const cached = found.question.isFollowUp ? undefined : this.answers.get(key);
    let response: AskResponse;
    if (cached || found.facts.length === 0 || found.refused) {
      response = cached ?? this.computed(found);
      yield { type: 'text', text: response.answer };
    } else {
      response = yield* this.askModel(question, found, names, history);
      if (!found.question.isFollowUp) this.answers.set(key, response);
    }
    await this.remember(userId, fixture.number, question, response.answer);
    yield { type: 'done', ...response };
  }

  private computed(found: Retrieval): AskResponse {
    return {
      answer: found.answer,
      refused: found.refused || !found.recognised,
      card: found.card,
      answeredBy: FROM_SCORECARD,
    };
  }

  /**
   * Lets a model phrase the answer, and checks every sentence before passing it on. If anything in
   * it is not backed by the facts, the fan gets the computed answer instead.
   */
  private async *askModel(
    question: string,
    found: Retrieval,
    names: Names,
    history: Exchange[],
  ): AsyncGenerator<AskEvent, AskResponse> {
    const { ai, log } = this.options;
    let answer = '';
    let pending = '';
    const { facts, mustName, question: asked, recognised } = found;
    const newCheck = () => new FactCheck(facts, names, mustName, asked.players);
    let check = newCheck();
    let problem: string | null = null;

    if (ai.isAvailable()) {
      yield { type: 'step', label: 'Writing the answer' };
      try {
        const events = ai.stream({
          messages: buildPrompt(question, found.facts, history),
          maxTokens: 500,
          temperature: 0.3,
          order: ['groq', 'gemini', 'openrouter'],
        });
        for await (const event of events) {
          if (event.type === 'restart') {
            if (answer) yield { type: 'restart' };
            answer = pending = '';
            check = newCheck();
            continue;
          }
          if (event.type === 'text') pending += event.text;
          const [sentences, rest] = event.type === 'end' ? [[pending], ''] : cutSentences(pending);
          pending = rest;
          for (const sentence of sentences) {
            const givesUp = sentence.includes(NOT_IN_DATA);
            // Now and then a model overlooks the answer to a plain question. Then ours is shown.
            if (givesUp && !(recognised && asked.isPlain)) {
              if (answer) yield { type: 'restart' };
              // Of two questions in one, we may have the answer to one ourselves.
              const refusal = recognised ? NOT_KNOWN : this.computed(found);
              yield { type: 'text', text: refusal.answer };
              return refusal;
            }
            problem = givesUp ? 'overlooked the answer' : check.problemWith(sentence);
            if (problem) break;
            answer += sentence;
            if (sentence) yield { type: 'text', text: sentence };
          }
          if (problem) break;
          if (event.type === 'end') {
            if (check.isOnTopic && answer.trim()) {
              const text = answer.trim();
              return { answer: text, refused: false, card: found.card, answeredBy: event.model };
            }
            problem = `should have named ${found.mustName.join(' and ')}`;
          }
        }
        log.warn({ question, answer: answer + pending, problem }, 'AI answer refused');
      } catch (error) {
        log.info({ err: error }, 'Answering from the scorecard');
      }
    }

    const response = this.computed(found);
    if (answer) yield { type: 'restart' };
    yield { type: 'text', text: response.answer };
    return response;
  }

  private async recent(userId: string, fixture: number): Promise<Exchange[]> {
    const rows = await this.select(userId, REMEMBERED);
    return rows
      .filter((row) => row.fixture === fixture)
      .map(({ role, content }) => ({ role, content }));
  }

  /** The conversation so far, oldest first, for a fan who comes back to the page. */
  async history(userId: string): Promise<SavedMessage[]> {
    const rows = await this.select(userId, HISTORY_SHOWN);
    return rows.map(({ id, role, content, createdAt }) => ({
      id,
      role,
      content,
      at: createdAt.toISOString(),
    }));
  }

  private async select(userId: string, limit: number) {
    const { db, match } = this.options;
    const rows = await db
      .select()
      .from(askMessages)
      .where(and(eq(askMessages.userId, userId), eq(askMessages.matchId, match.id)))
      .orderBy(desc(askMessages.id))
      .limit(limit);
    return rows.reverse();
  }

  async clear(userId: string): Promise<void> {
    const { db, match } = this.options;
    await db
      .delete(askMessages)
      .where(and(eq(askMessages.userId, userId), eq(askMessages.matchId, match.id)));
  }

  private async remember(
    userId: string,
    fixture: number,
    question: string,
    answer: string,
  ): Promise<void> {
    const row = { userId, matchId: this.options.match.id, fixture };
    await this.options.db.insert(askMessages).values([
      { ...row, role: 'user', content: question },
      { ...row, role: 'assistant', content: answer },
    ]);
  }
}
