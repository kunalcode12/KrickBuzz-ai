import type { Ball, InningsState, LiveMessage, VoiceId } from '@krikbuzz/shared';
import type { AiGateway } from '../ai/gateway';
import type { Logger } from '../lib/logger';
import type { MatchStore } from '../matches/match.store';
import { CHARACTERS } from './characters';
import { describeForAi, isFaithful } from './line-check';

const LONGEST_WAIT_MS = 8_000;
const MAX_WAITING = 12;

const RULES = `You are a cricket commentator and write the ball-by-ball text of an app.
You get one JSON object per ball. Retell each ball in one line of at most 20 words, the way you would say it on air.
- The bowler bowls the ball and the batter plays the shot. Stick to what_happened. Never say the ball had a different result.
- Add energy, not facts. Never mention the crowd, weather, bowling speed, records, history or anything else that is not in the data.
- Do not use a number unless it is in that ball's data.
- Pick the detail that matters instead of listing all of them. A quiet ball gets a calm line, a six or a wicket a loud one.
- Begin every line differently, and never with "bowler to batter". Use British spelling.`;

/** With a character, the same request brings back every ball told in two ways. */
function instructionsFor(voice: VoiceId | null): string {
  const reply = 'Reply with one JSON object per line and nothing else, in the same order:';
  if (!voice || voice === 'desk') return `${RULES}\n${reply} {"seq": 12, "line": "..."}`;
  return `${RULES}
Also write "fan": the same ball told by the character below, in at most 25 words. The character has a style of its own but follows the same rules about facts and numbers.
${CHARACTERS[voice]}
${reply} {"seq": 12, "line": "...", "fan": "..."}`;
}

interface Waiting {
  ball: Ball;
  innings: InningsState;
}

interface WriterOptions {
  ai: AiGateway;
  store: MatchStore;
  log: Logger;
  announce: (message: LiveMessage) => void;
  isAnyoneWatching: () => boolean;
  /** The character most fans are listening to, if any. */
  favouriteVoice: () => VoiceId | null;
}

/** The desk's line about a ball, and perhaps a character's. */
type Told = Partial<Record<'line' | 'fan', string>>;

/** Reads one object per line and ignores anything that is not one. */
function parseLines(text: string): Map<number, Told> {
  const lines = new Map<number, Told>();
  for (const [json] of text.matchAll(/\{[^{}]*\}/g)) {
    try {
      const { seq, line, fan } = JSON.parse(json) as Record<string, unknown>;
      lines.set(Number(seq), {
        ...(typeof line === 'string' && { line: line.trim() }),
        ...(typeof fan === 'string' && { fan: fan.trim() }),
      });
    } catch {
      // A line cut short. The ball keeps the commentary it already has.
    }
  }
  return lines;
}

/**
 * Replaces the instant commentary with a livelier line from an AI model, a few seconds after the
 * ball. It runs beside the live feed and never in front of it: if the AI is slow, wrong or out of
 * quota, fans simply keep the line that arrived with the ball.
 */
export class CommentaryWriter {
  private waiting: Waiting[] = [];
  private timer: NodeJS.Timeout | null = null;
  private writing = false;

  constructor(private readonly options: WriterOptions) {}

  add(ball: Ball, innings: InningsState): void {
    const { ai, isAnyoneWatching } = this.options;
    if (!isAnyoneWatching() || !ai.isAvailable(true)) return;
    this.waiting.push({ ball, innings });
    if (this.waiting.length > MAX_WAITING) this.waiting.shift();

    // Several balls share one request, more of them when the day's quota is running low.
    const enough = ai.dailyBudgetLeft > 0.5 ? 3 : 6;
    const bigMoment = ball.wicket !== null || ball.batRuns === 6;
    if (bigMoment || this.waiting.length >= enough) void this.flush();
    else this.timer ??= setTimeout(() => void this.flush(), LONGEST_WAIT_MS);
  }

  private async flush(): Promise<void> {
    if (this.writing || this.waiting.length === 0) return;
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    const batch = this.waiting.splice(0);
    this.writing = true;
    try {
      await this.write(batch);
    } catch (error) {
      this.options.log.debug({ err: error }, 'No AI commentary for these balls');
    } finally {
      this.writing = false;
    }
  }

  private async write(batch: Waiting[]): Promise<void> {
    const { ai, store, log, announce, favouriteVoice } = this.options;
    const voice = favouriteVoice();
    const data = batch.map(({ ball, innings }) => JSON.stringify(describeForAi(ball, innings)));
    const { text, model } = await ai.complete({
      messages: [
        { role: 'system', content: instructionsFor(voice) },
        { role: 'user', content: data.join('\n') },
      ],
      maxTokens: 200 + batch.length * (voice ? 160 : 80),
      temperature: 0.9,
      order: ['gemini', 'groq', 'openrouter'],
      background: true,
      // Nobody is waiting for these lines, so a slow model gets more time.
      silenceMs: 8_000,
    });

    const written = parseLines(text);
    const told = (by: keyof Told) =>
      batch.flatMap(({ ball, innings }) => {
        const line = written.get(ball.seq)?.[by];
        return line && isFaithful(line, ball, innings) ? [{ seq: ball.seq, text: line }] : [];
      });
    const lines = told('line');
    const inCharacter = voice ? told('fan') : [];
    if (lines.length < batch.length) {
      log.info(
        { model, asked: batch.length, kept: lines.length },
        'Some AI commentary was refused',
      );
    }
    const { matchId } = batch[0]!.ball;
    if (lines.length > 0) await store.saveCommentary(matchId, lines);
    if (voice && inCharacter.length > 0) await store.saveVoice(matchId, voice, inCharacter);
    const all = [...lines, ...inCharacter.map((line) => ({ ...line, voice: voice! }))];
    if (all.length > 0) announce({ type: 'commentary', lines: all });
  }

  close(): void {
    if (this.timer) clearTimeout(this.timer);
    this.waiting = [];
  }
}
