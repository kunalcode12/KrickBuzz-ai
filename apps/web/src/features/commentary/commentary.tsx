'use client';

import {
  ballMark,
  overLabel,
  surname,
  type Ball,
  type EmojiCounts,
  type InningsSummary,
  type MatchState,
  type OverLine,
  type VoiceId,
} from '@krikbuzz/shared';
import { MessageCircle, Sparkle } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { memo, useMemo, useState } from 'react';
import { BallDot } from '@/components/ui/ball';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/card';
import { Notice } from '@/components/ui/notice';
import { PlayerPhoto } from '@/components/ui/player-photo';
import { useVoice } from '@/features/commentators/choice';
import { eventOf, moodFor } from '@/features/commentators/event';
import { useLines, type Lines } from '@/features/commentators/lines';
import { Portrait } from '@/features/commentators/portrait';
import { useLive } from '@/features/live/store';
import { talkAbout } from '@/features/match-centre/panel';
import { cn } from '@/lib/cn';
import { useIsWide } from '@/lib/hooks';
import { buildEntries, isHighlight, type Entry } from './entries';
import { StoryCard } from './story-card';
import { BIG_WORDS, toldBy, type Told } from './words';

const PAGE = 40;

type BallEntry = Extract<Entry, { kind: 'ball' }>;

/** Who tells it. Every line of the list is in the words of the same character. */
interface Teller {
  voice: VoiceId;
  lines: Lines | undefined;
}

/** What fans have thrown at this ball. */
function Counts({ counts, onColour }: { counts: EmojiCounts | undefined; onColour?: boolean }) {
  const list = Object.entries(counts ?? {}).sort((a, b) => b[1] - a[1]);
  if (list.length === 0) return null;
  return (
    <ul aria-label="Reactions" className="figures flex flex-wrap gap-1.5 pt-1 text-sm">
      {list.slice(0, 5).map(([emoji, count]) => (
        <li
          key={emoji}
          className={cn(
            'animate-fade rounded-full px-2 py-0.5 font-medium',
            onColour ? 'bg-white/55' : 'bg-sunken text-muted',
          )}
        >
          {emoji} {count}
        </li>
      ))}
    </ul>
  );
}

/* A new key replays the fade when the AI's line takes over from the instant one. */
const Words = ({ told }: { told: Told }) => (
  <p key={told.byAi ? 'ai' : 'own'} className={cn(told.byAi && 'animate-fade')}>
    {told.text}
    {told.byAi && (
      <Sparkle className="ml-1.5 inline size-3.5 align-[-0.1em]" aria-label="Written by AI" />
    )}
  </p>
);

interface BallProps {
  entry: BallEntry;
  told: Told;
  counts: EmojiCounts | undefined;
}

function BallLine({ entry: { ball }, told, counts }: BallProps) {
  return (
    <div className="grid grid-cols-[2.25rem_1fr] gap-3 pb-4">
      <BallDot mark={ballMark(ball)} />
      <div>
        <p className="figures text-sm text-muted">
          {overLabel(ball)}, {surname(ball.bowler)} to {surname(ball.batter)}
        </p>
        <Words told={told} />
        <Counts counts={counts} />
      </div>
    </div>
  );
}

/** Takes the ball along to the chat. On a phone that is another page. */
function TalkButton({ ball, about }: { ball: Ball; about: string }) {
  const router = useRouter();
  const isWide = useIsWide();
  return (
    <button
      type="button"
      aria-label={`Talk about it in the chat: ${about}`}
      title="Talk about it in the chat"
      onClick={() => {
        talkAbout(ball);
        if (!isWide) router.push('/chat');
      }}
      className="ml-auto grid size-9 shrink-0 place-items-center rounded-full bg-white/55 transition-[scale,background-color] hover:bg-white/85 active:scale-90"
    >
      <MessageCircle className="size-4.5" />
    </button>
  );
}

interface BigBallProps extends BallProps {
  voice: VoiceId;
  hasChat: boolean;
}

/** Boundaries, wickets and milestones get a card in their own colour, and a face to go with it. */
function BigBall({ entry, told, counts, voice, hasChat }: BigBallProps) {
  const { ball, milestone, batting } = entry;
  const event = eventOf(ball, milestone);
  const { word, look } = BIG_WORDS[event]!;
  const player = ball.wicket?.player ?? ball.batter;
  return (
    <article className={cn('relative mb-4 grid gap-2.5 rounded-3xl p-3.5 text-ink', look)}>
      <header className="flex items-center gap-3">
        {batting && (
          <PlayerPhoto name={player} colour={batting.colour} className="size-12 ring-3 ring-ink" />
        )}
        <div className="min-w-0 flex-1">
          <p className="display truncate text-[1.7rem] leading-none uppercase">{word}</p>
          <p className="figures mt-1 truncate text-sm font-medium">
            {surname(player)}, {overLabel(ball)}
          </p>
        </div>
        <Portrait voice={voice} mood={moodFor(event)} className="size-13 ring-3 ring-ink" />
      </header>
      <div className="font-medium">
        <Words told={told} />
        {milestone && (
          <p className="figures">
            {milestone.runs} from {milestone.balls} balls
          </p>
        )}
      </div>
      <div className="-mt-1 flex items-end gap-2">
        <Counts counts={counts} onColour />
        {hasChat && (
          <TalkButton ball={ball} about={`${word}, ${surname(player)}, ${overLabel(ball)}`} />
        )}
      </div>
    </article>
  );
}

function OverRow({ over, city }: { over: OverLine; city: string }) {
  return (
    <p className="figures mb-4 flex justify-between gap-4 border-t border-line pt-3 font-medium text-muted">
      <span>
        Over {over.over + 1}: {over.runs} run{over.runs === 1 ? '' : 's'}
        {over.wickets > 0 && `, ${over.wickets} wicket${over.wickets === 1 ? '' : 's'}`}
      </span>
      <span>
        {city} {over.total.runs}/{over.total.wickets}
      </span>
    </p>
  );
}

interface EntryRowProps extends Teller {
  entry: Entry;
  counts: EmojiCounts | undefined;
  hasChat: boolean;
}

const EntryRow = memo(function EntryRow({ entry, counts, voice, lines, hasChat }: EntryRowProps) {
  if (entry.kind === 'over') return <OverRow over={entry.over} city={entry.city} />;
  if (entry.kind === 'story')
    return <StoryCard summary={entry.summary} city={entry.city} className="mb-4" />;
  const { ball, milestone } = entry;
  const told = toldBy(voice, lines, ball, milestone);
  const isBig = BIG_WORDS[eventOf(ball, milestone)] !== undefined;
  return isBig ? (
    <BigBall entry={entry} told={told} counts={counts} voice={voice} hasChat={hasChat} />
  ) : (
    <BallLine entry={entry} told={told} counts={counts} />
  );
});

export function CommentarySkeleton() {
  return (
    <div className="grid gap-5" aria-hidden>
      {[72, 88, 64, 80, 70].map((width) => (
        <div key={width} className="grid grid-cols-[2.25rem_1fr] gap-3">
          <Skeleton className="size-9 rounded-full" />
          <div className="grid gap-2">
            <Skeleton className="h-3 w-10 rounded-full" />
            <Skeleton className="h-4 rounded-full" />
            <div style={{ width: `${width}%` }}>
              <Skeleton className="h-4 rounded-full" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

interface CommentaryProps {
  match: MatchState;
  balls: Ball[];
  summaries: InningsSummary[];
  reactions?: Record<number, EmojiCounts>;
  /** Keeps only the moments worth hearing about. */
  highlights?: boolean;
  /** Only the match that everybody is watching right now has one. */
  hasChat?: boolean;
}

const NONE: Record<number, EmojiCounts> = {};

/** Every ball in words, newest on top. */
export function Commentary({
  match,
  balls,
  summaries,
  reactions = NONE,
  highlights = false,
  hasChat = false,
}: CommentaryProps) {
  const voice = useVoice();
  const lines = useLines(voice);
  const [shown, setShown] = useState(PAGE);
  // Only balls that arrive while this is open slide in. The first page is simply there.
  const [openedAt] = useState(match.lastSeq);

  const entries = useMemo(() => {
    const all = buildEntries(match, balls, summaries);
    return highlights ? all.filter(isHighlight) : all;
  }, [match, balls, summaries, highlights]);

  if (entries.length === 0) {
    return (
      <Notice
        mood={highlights ? 'asleep' : 'happy'}
        title={highlights ? 'Nothing big yet' : 'Here we go'}
      >
        {highlights
          ? 'Wickets, sixes and milestones will be collected here.'
          : 'The first ball is on its way.'}
      </Notice>
    );
  }

  return (
    <>
      <ol>
        {entries.slice(0, shown).map((entry) => {
          const isNew = entry.kind === 'ball' && entry.ball.seq > openedAt;
          return (
            <li key={entry.key} className={cn('grid', isNew && 'animate-open')}>
              <div className="min-h-0 overflow-hidden">
                <EntryRow
                  entry={entry}
                  counts={entry.kind === 'ball' ? reactions[entry.ball.seq] : undefined}
                  voice={voice}
                  lines={lines}
                  hasChat={hasChat}
                />
              </div>
            </li>
          );
        })}
      </ol>
      {entries.length > shown && (
        <Button variant="soft" className="w-full" onClick={() => setShown(shown + PAGE)}>
          Show earlier balls
        </Button>
      )}
    </>
  );
}

/** The commentary of the match being played right now. */
export function LiveCommentary({ highlights }: { highlights?: boolean }) {
  const data = useLive((s) => s.data);
  const isLive = useLive((s) => s.kind === 'live');
  if (!data) return <CommentarySkeleton />;
  return <Commentary {...data} highlights={highlights} hasChat={isLive} />;
}
