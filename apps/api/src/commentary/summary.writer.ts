import {
  runRate,
  type InningsState,
  type InningsSummary,
  type LiveMessage,
  type MatchResult,
} from '@krikbuzz/shared';
import { z } from 'zod';
import { FactCheck } from '../ai/fact-check';
import type { AiGateway } from '../ai/gateway';
import type { Fact } from '../ask/facts';
import { Names } from '../ask/question';
import type { Logger } from '../lib/logger';
import type { MatchStore } from '../matches/match.store';
import {
  battersByRuns,
  biggestPartnership,
  boundaries,
  bowlersByWickets,
  economy,
  figures,
  landmark,
  oversText,
  phase,
  plural,
  scoreOf,
} from '../matches/stats';

const INSTRUCTIONS = `You write the summary shown when an innings of a cricket match ends.
Use only the facts you are given. Never add a number, a name or an event that is not in them, and do not calculate new numbers.
Reply with JSON and nothing else: {"headline": "...", "body": "...", "highlights": ["...", "...", "..."]}
- headline: at most 9 words.
- body: two or three short sentences about how the innings went.
- highlights: exactly 3, each one short sentence about a different moment or player.
Use British spelling.`;

const replySchema = z.object({
  headline: z.string().trim().min(5).max(90),
  body: z.string().trim().min(20).max(500),
  highlights: z.array(z.string().trim().min(5).max(160)).length(3),
});

type SummaryText = z.infer<typeof replySchema>;

/** Everything a model gets to know about one innings. */
export function inningsFacts(innings: InningsState, result: MatchResult | null): Fact[] {
  const { batting, bowling } = innings;
  const powerplay = phase(innings, 'powerplay');
  const death = phase(innings, 'death');
  const stand = biggestPartnership(innings);
  const { fours, sixes } = boundaries(innings);
  const team = (text: string): Fact => ({ about: [], text });
  return [
    team(`${batting.name} batted against ${bowling.name} in innings ${innings.number}.`),
    team(
      `Total: ${scoreOf(innings)} in ${oversText(innings.legalBalls)}, run rate ${runRate(innings.runs, innings.legalBalls)}.`,
    ),
    team(
      innings.target
        ? `They were chasing a target of ${innings.target}.`
        : `They batted first, so they were not chasing anything. ${bowling.name} now need ${innings.runs + 1} to win.`,
    ),
    ...battersByRuns(innings)
      .slice(0, 4)
      .map((b) => ({
        about: [b.name],
        text: `${b.name} scored ${b.runs} off ${b.balls} balls with ${plural(b.fours, 'four')} and ${plural(b.sixes, 'six', 'sixes')}${landmark(b.runs)}${b.dismissal ? '' : ', not out'}.`,
      })),
    ...bowlersByWickets(innings)
      .slice(0, 3)
      .map((b) => ({
        about: [b.name],
        text: `${b.name} bowled ${oversText(b.legalBalls)}, ${plural(b.maidens, 'maiden')}, for ${b.runs} runs and ${plural(b.wickets, 'wicket')}, economy ${economy(b)}.`,
      })),
    {
      about: stand.batters,
      text: `Biggest partnership: ${stand.batters.join(' and ')}, ${stand.runs} runs off ${stand.balls} balls.`,
    },
    ...(powerplay
      ? [team(`Powerplay: ${powerplay.runs} runs for ${plural(powerplay.wickets, 'wicket')}.`)]
      : []),
    ...(death
      ? [team(`Overs 16 to 20: ${death.runs} runs for ${plural(death.wickets, 'wicket')}.`)]
      : []),
    team(`Boundaries: ${plural(fours, 'four')} and ${plural(sixes, 'six', 'sixes')}.`),
    ...(result ? [team(`Result: ${result.text}.`)] : []),
  ];
}

/** "Leaves them 182 to chase" looks ahead and is fine. "Anchored the chase" is not. */
const speaksOfAChase = (text: string) =>
  /\bchas(e|es|ed|ing)\b/i.test(
    text.replace(/\bto chase\b|\bchas(e|ing)( down)?( a target)?( of)? \d+/gi, ''),
  );

/** Why a summary cannot be published, or null when every sentence is backed by the facts. */
export function problemWithSummary(
  { headline, body, highlights }: SummaryText,
  facts: Fact[],
  innings: InningsState,
): string | null {
  const names = new Names({ teams: [innings.batting, innings.bowling] });
  const check = new FactCheck(facts, names);
  // In a Headline Like This One every word looks like a name, so it is read in lower case.
  const sentences = [headline.toLowerCase(), ...body.split(/(?<=[.!?])\s+/), ...highlights];
  for (const sentence of sentences) {
    const problem = check.problemWith(sentence);
    if (problem) return problem;
  }
  const tellsOfAChase = !innings.target && speaksOfAChase(sentences.join(' '));
  return tellsOfAChase ? 'a chase in the first innings' : null;
}

function topScorers(innings: InningsState): string {
  const ranked = battersByRuns(innings);
  const { runs, balls } = ranked[0]!;
  const level = ranked.filter((b) => b.runs === runs).map((b) => b.name);
  if (runs === 0) return 'Nobody scored a run with the bat.';
  return level.length > 1
    ? `${level.join(' and ')} top scored with ${runs} each.`
    : `${level[0]} top scored with ${runs} off ${plural(balls, 'ball')}.`;
}

/** Written from the scorecard alone, so there is always a summary, with or without AI. */
export function plainSummary(
  fixture: number,
  innings: InningsState,
  result: MatchResult | null,
): InningsSummary {
  const [best] = bowlersByWickets(innings);
  const stand = biggestPartnership(innings);
  const powerplay = phase(innings, 'powerplay');
  return {
    fixture,
    innings: innings.number,
    headline: result ? result.text : `${innings.batting.name} set a target of ${innings.runs + 1}`,
    body: [
      `${innings.batting.name} made ${scoreOf(innings)} in ${oversText(innings.legalBalls)}, at ${runRate(innings.runs, innings.legalBalls)} an over.`,
      powerplay &&
        `The powerplay brought ${powerplay.runs} runs for ${plural(powerplay.wickets, 'wicket')}.`,
    ]
      .filter(Boolean)
      .join(' '),
    highlights: [
      topScorers(innings),
      `${best!.name} finished with ${figures(best!)} from ${oversText(best!.legalBalls)}.`,
      `${stand.batters.join(' and ')} put on ${stand.runs}, the biggest stand of the innings.`,
    ],
    writtenBy: 'auto',
  };
}

interface WriterOptions {
  ai: AiGateway;
  store: MatchStore;
  log: Logger;
  announce: (message: LiveMessage) => void;
  isAnyoneWatching: () => boolean;
}

export class SummaryWriter {
  constructor(private readonly options: WriterOptions) {}

  /** Publishes a plain summary at once, then swaps in the AI version if a good one arrives. */
  async write(
    matchId: string,
    fixture: number,
    innings: InningsState,
    result: MatchResult | null,
  ): Promise<void> {
    const { ai, isAnyoneWatching, log } = this.options;
    const plain = plainSummary(fixture, innings, result);
    await this.publish(matchId, plain);
    if (!isAnyoneWatching() || !ai.isAvailable()) return;
    try {
      const facts = inningsFacts(innings, result);
      // An innings ends only once, so a model that slips up gets a second try.
      const written = (await this.askAi(innings, facts)) ?? (await this.askAi(innings, facts));
      if (written) await this.publish(matchId, { ...plain, ...written, writtenBy: 'ai' });
    } catch (error) {
      log.info({ err: error }, 'Keeping the plain innings summary');
    }
  }

  private async askAi(innings: InningsState, facts: Fact[]): Promise<SummaryText | null> {
    const { text, model } = await this.options.ai.complete({
      messages: [
        { role: 'system', content: INSTRUCTIONS },
        { role: 'user', content: facts.map((fact) => fact.text).join('\n') },
      ],
      maxTokens: 700,
      temperature: 0.5,
      order: ['gemini', 'groq', 'openrouter'],
      silenceMs: 8_000,
    });
    const json = text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1);
    const reply = replySchema.safeParse(JSON.parse(json));
    if (!reply.success) return null;
    const problem = problemWithSummary(reply.data, facts, innings);
    if (!problem) return reply.data;
    this.options.log.info({ model, problem, summary: reply.data }, 'AI summary refused');
    return null;
  }

  private async publish(matchId: string, summary: InningsSummary): Promise<void> {
    await this.options.store.saveSummary(matchId, summary);
    this.options.announce({ type: 'summary', summary });
  }
}
