'use client';

import {
  currentInnings,
  formatOvers,
  surname,
  type InningsState,
  type MatchState,
} from '@krikbuzz/shared';
import { Maximize2, Mic, MicOff, Minimize2, Volume2, VolumeX } from 'lucide-react';
import type { ComponentProps } from 'react';
import { Crest } from '@/components/ui/crest';
import { PlayerPhoto } from '@/components/ui/player-photo';
import { Segmented } from '@/components/ui/tabs';
import { EmojiBar } from '@/features/cheering/emoji-bar';
import { toldBy } from '@/features/commentary/words';
import { characterOf } from '@/features/commentators/characters';
import { useCommentator, useVoice } from '@/features/commentators/choice';
import { toggleCommentator } from '@/features/commentators/commentator';
import { eventOf, moodFor, newestMilestone } from '@/features/commentators/event';
import { useLines } from '@/features/commentators/lines';
import { Portrait } from '@/features/commentators/portrait';
import { chooseVoice } from '@/features/commentators/voice-sheet';
import type { MomentKind } from '@/features/live/live-data';
import { useLive, useMatch } from '@/features/live/store';
import { OverStrip } from '@/features/scoreboard/over-strip';
import { Score } from '@/features/scoreboard/scoreboard';
import { situation } from '@/features/scoreboard/situation';
import { StatusPill } from '@/features/scoreboard/status-pill';
import { cn } from '@/lib/cn';
import { useIsWide } from '@/lib/hooks';
import type { Camera } from './director';
import { useStadium } from './settings';

/*
 * Everything that lies on top of the stadium. On a narrow picture it sits in two blocks at the top
 * and at the bottom. A wide one has room for a block in every corner.
 */

/** The two who face each other. */
function Duel({ innings }: { innings: InningsState }) {
  const batter = innings.batters.find((line) => line.name === innings.striker);
  const bowler = innings.bowlers.find((line) => line.name === innings.bowler);
  return (
    <div className="figures flex min-h-8 items-center justify-between gap-3 px-2 py-1 text-sm">
      {batter && (
        <p key={batter.name} className="flex min-w-0 animate-fade items-center gap-1.5">
          <PlayerPhoto name={batter.name} colour={innings.batting.colour} className="size-7" />
          <span className="truncate">
            <span className="sr-only">On strike: </span>
            {surname(batter.name)} <strong>{batter.runs}</strong> ({batter.balls})
          </span>
        </p>
      )}
      {bowler && (
        <p key={bowler.name} className="ml-auto flex min-w-0 animate-fade items-center gap-1.5">
          <span className="truncate">
            <span className="sr-only">Bowling: </span>
            {surname(bowler.name)}{' '}
            <strong>
              {bowler.wickets}/{bowler.runs}
            </strong>
          </span>
          <PlayerPhoto name={bowler.name} colour={innings.bowling.colour} className="size-7" />
        </p>
      )}
    </div>
  );
}

/** The score as television shows it, with the badge and the colour of the side that is batting. */
function ScoreBug({ match, isFull }: { match: MatchState; isFull: boolean }) {
  const innings = currentInnings(match);
  // There is more to read where there is more room.
  const roomy = cn('flat:hidden', isFull ? 'flex' : 'hidden @3xl:flex');
  return (
    <div className="absolute inset-x-2.5 top-2.5 overflow-hidden rounded-[1.35rem] bg-ink/90 @3xl:inset-x-auto @3xl:top-4 @3xl:left-4 @3xl:w-84">
      <div data-team={innings.batting.colour} className="bg-team px-3 py-2 text-ink">
        <div className="flex items-center gap-2.5">
          <Crest team={innings.batting} className="size-9" />
          <Score small match={match} className="text-[2.1rem]" />
          <span className="display figures text-xl leading-none opacity-85">
            {formatOvers(innings.legalBalls)}
          </span>
          <StatusPill className="ml-auto text-sm" />
        </div>
        <OverStrip
          innings={innings}
          seq={match.lastSeq}
          className={cn('mt-2 w-53 gap-1.5 text-base', roomy)}
        />
      </div>
      <Duel innings={innings} />
      <p className={cn('display px-3.5 pb-2 text-base leading-tight', roomy)}>{situation(match)}</p>
    </div>
  );
}

interface CaptionProps {
  match: MatchState;
  isFull: boolean;
  className: string | undefined;
}

/** What the commentator says about the last ball that has landed. */
function Caption({ match, isFull, className }: CaptionProps) {
  const voice = useVoice();
  const lines = useLines(voice);
  const inTheAir = useStadium((s) => s.inTheAir);
  const ball = useLive((s) => s.data?.balls.findLast((b) => b.seq !== inTheAir));
  const { name, hello } = characterOf(voice);

  const innings = ball && match.innings[ball.innings - 1];
  const milestone = innings ? newestMilestone(ball, innings) : null;
  const text = ball ? toldBy(voice, lines, ball, milestone).text : hello;
  return (
    <div
      className={cn(
        'flex items-end gap-2 @3xl:absolute @3xl:bottom-4 @3xl:left-4 @3xl:w-104 flat:w-88',
        className,
      )}
    >
      <button
        type="button"
        aria-label={`Change the commentator, now ${name}`}
        onClick={chooseVoice}
        className="pointer-events-auto rounded-full transition-[scale] active:scale-95"
      >
        <Portrait
          voice={voice}
          mood={ball ? moodFor(eventOf(ball, milestone)) : 'happy'}
          beat={ball?.seq}
          className="size-12 ring-2 ring-ink @3xl:size-16 flat:size-12"
        />
      </button>
      <p
        key={ball?.seq ?? 0}
        className="min-w-0 origin-bottom-left animate-pop rounded-2xl rounded-bl-md border-2 border-ink bg-white px-3 py-2 text-sm leading-snug text-ink @3xl:text-base flat:text-sm"
      >
        <span className={cn('flat:line-clamp-2', isFull ? 'line-clamp-4' : 'line-clamp-2')}>
          {text}
        </span>
      </p>
    </div>
  );
}

const STICKERS: Record<MomentKind, { word: string; look: string }> = {
  six: { word: 'Six', look: 'bg-butter' },
  four: { word: 'Four', look: 'bg-ice' },
  wicket: { word: 'Out', look: 'bg-coral' },
  fifty: { word: 'Fifty', look: 'bg-violet' },
  hundred: { word: 'Hundred', look: 'bg-violet' },
};

/** Screen readers hear about it from the announcer instead. */
function Sticker() {
  const moment = useLive((s) => s.data?.moment ?? null);
  const inTheAir = useStadium((s) => s.inTheAir);
  const isLast = useLive((s) => s.data?.balls.at(-1)?.seq === moment?.seq);
  if (!moment || !isLast || inTheAir === moment.seq) return null;
  const { word, look } = STICKERS[moment.kind];
  return (
    <div aria-hidden className="absolute inset-x-0 top-[27%] grid justify-items-center">
      <div
        key={moment.seq}
        className={cn(
          'max-w-[86%] animate-[sticker_1.8s_var(--ease-soft)_both] rounded-3xl border-[3px] border-ink px-6 pt-1.5 pb-2.5 text-center text-ink motion-reduce:hidden',
          look,
        )}
      >
        <p className="display text-6xl leading-none uppercase @3xl:text-7xl">{word}</p>
        <p className="mt-1 truncate text-sm font-medium">{moment.detail}</p>
      </div>
    </div>
  );
}

const CAMERAS = [
  { value: 'tv', label: 'TV' },
  { value: 'stands', label: 'Stands' },
  { value: 'above', label: 'Above' },
] as const;

function ToolButton({ className, ...props }: ComponentProps<'button'>) {
  return (
    <button
      type="button"
      className={cn(
        'inline-flex size-11.5 shrink-0 items-center justify-center gap-2 rounded-full bg-ink/85 font-medium text-white transition-[scale,background-color] active:scale-95 aria-pressed:bg-butter aria-pressed:text-ink @max-xs:size-10',
        className,
      )}
      {...props}
    />
  );
}

function Tools({ isFull, onFull }: HudProps) {
  const { camera, hasSound } = useStadium();
  const isSpoken = useCommentator((s) => s.on);
  const label = 'hidden @5xl:inline';
  const wide = '@5xl:w-auto @5xl:px-4';
  return (
    <div className="pointer-events-auto flex items-center gap-1.5 @3xl:absolute @3xl:top-4 @3xl:right-4">
      <Segmented<Camera>
        tone="picture"
        label="Where to watch from"
        options={CAMERAS}
        value={camera}
        onChange={(to) => useStadium.setState({ camera: to })}
        className="min-w-0 flex-1 text-sm @3xl:w-56 @3xl:flex-none @max-xs:text-xs"
      />
      <ToolButton
        aria-pressed={isSpoken}
        aria-label="Commentary out loud"
        title="Commentary out loud"
        onClick={toggleCommentator}
        className={wide}
      >
        {isSpoken ? <Mic className="size-5" /> : <MicOff className="size-5" />}
        <span className={label}>Commentary</span>
      </ToolButton>
      <ToolButton
        aria-pressed={hasSound}
        aria-label="Crowd noise"
        title="Crowd noise"
        onClick={() => useStadium.setState({ hasSound: !hasSound })}
        className={wide}
      >
        {hasSound ? <Volume2 className="size-5" /> : <VolumeX className="size-5" />}
        <span className={label}>Crowd</span>
      </ToolButton>
      <ToolButton
        aria-label={isFull ? 'Leave full screen' : 'Full screen'}
        title={isFull ? 'Leave full screen' : 'Full screen'}
        onClick={onFull}
      >
        {isFull ? <Minimize2 className="size-5" /> : <Maximize2 className="size-5" />}
      </ToolButton>
    </div>
  );
}

interface HudProps {
  isFull: boolean;
  onFull: () => void;
}

export function Hud({ isFull, onFull }: HudProps) {
  const match = useMatch();
  const isLive = useLive((s) => s.kind === 'live');
  // On a wide page the commentator already sits right next to the stadium.
  const hasCaption = !useIsWide() || isFull;
  // In full screen, a replay has its own buttons at the very bottom.
  const hasControls = isFull && !isLive;
  if (!match) return null;
  return (
    <section
      aria-label="Live score"
      className="pointer-events-none absolute text-white"
      // Clear of the notch and the bar at the bottom of a phone.
      style={{
        inset: isFull
          ? 'env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)'
          : 0,
      }}
    >
      <ScoreBug match={match} isFull={isFull} />
      <Sticker />
      <div
        className={cn(
          'absolute inset-x-2.5 grid gap-2 *:min-w-0 @3xl:contents',
          hasControls ? 'bottom-31 flat:bottom-20' : 'bottom-2.5',
        )}
      >
        {hasCaption && (
          <Caption
            match={match}
            isFull={isFull}
            className={hasControls ? '@3xl:bottom-32 flat:bottom-4' : undefined}
          />
        )}
        {isLive && (
          <EmojiBar
            dark
            className={cn(
              'pointer-events-auto @3xl:absolute @3xl:right-4 @3xl:bottom-4 @3xl:flex',
              isFull ? 'flex' : 'hidden',
            )}
          />
        )}
        <Tools isFull={isFull} onFull={onFull} />
      </div>
    </section>
  );
}
