'use client';

import { speakBall, speakOver, type Ball, type VoiceId } from '@krikbuzz/shared';
import { useEffect } from 'react';
import { toast } from '@/components/ui/toast';
import type { LiveData } from '@/features/live/live-data';
import { useOnStage } from '@/features/live/store';
import { canSpeak, speak, stopSpeaking } from '@/features/voice/speech';
import { characterOf } from './characters';
import { useCommentator } from './choice';
import { eventOf, isBig, newestMilestone } from './event';
import { lineFor, linesOf, useLines } from './lines';

/** Lets the character say hello, which is also how a fan hears that the sound works. */
export function introduce(voice: VoiceId): void {
  const { hello, manner } = characterOf(voice);
  speak(hello, { manner });
}

export function setCommentator(on: boolean): void {
  if (on && !canSpeak()) {
    toast('This browser has no voice to read with.');
    return;
  }
  useCommentator.setState({ on });
  if (on) introduce(useCommentator.getState().voice);
  else stopSpeaking();
}

export const toggleCommentator = () => setCommentator(!useCommentator.getState().on);

function sayBall(ball: Ball, { match }: LiveData, voice: VoiceId): void {
  const innings = match.innings[ball.innings - 1]!;
  const milestone = newestMilestone(ball, innings);
  const line = lineFor(voice, linesOf(voice), ball, milestone);
  const words = line ? `${line} ${speakOver(innings)}` : speakBall(ball, innings);
  speak(words, {
    interrupt: isBig(eventOf(ball, milestone)),
    manner: characterOf(voice).manner,
  });
}

/** Speaks each new ball. A wicket or boundary cuts in, a plain ball is left out if it would. */
export function Commentator() {
  const { on, voice } = useCommentator();
  const store = useOnStage((s) => s.store);
  useLines(voice);

  useEffect(() => {
    if (!on) return;
    let spoken = store.getState().data?.match.lastSeq ?? 0;
    const unsubscribe = store.subscribe(({ data }) => {
      const seq = data?.match.lastSeq ?? 0;
      if (!data || seq === spoken) return;
      // Balls that were missed or skipped are not read out one after the other.
      const isNext = seq === spoken + 1 && seq > data.catchingUpTo;
      spoken = seq;
      const ball = data.balls.at(-1);
      if (isNext && ball?.seq === seq) sayBall(ball, data, voice);
    });
    return () => {
      unsubscribe();
      stopSpeaking();
    };
  }, [on, voice, store]);

  return null;
}
