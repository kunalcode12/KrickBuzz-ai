'use client';

import type { Recording } from '@krikbuzz/shared';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Button, buttonClass } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/card';
import { Notice } from '@/components/ui/notice';
import { liveStore, MatchSource, useOnStage } from '@/features/live/store';
import { MatchCentre } from '@/features/match-centre/match-centre';
import { ApiError, errorText } from '@/lib/api';
import { AS_IT_WAS, freshTake, useClassics, useRecording, type Take } from './classics';
import { Controls } from './controls';
import { Ending } from './ending';
import { Intro } from './intro';
import { Playback } from './playback';

interface PlayerProps {
  recording: Recording;
  onTake: (take: Take) => void;
}

/** The match centre, showing a match that this browser plays all by itself. */
function Player({ recording, onTake }: PlayerProps) {
  const [playback] = useState(() => new Playback(recording));

  useEffect(() => {
    useOnStage.setState({ store: playback.store });
    playback.play();
    return () => {
      playback.pause();
      useOnStage.setState({ store: liveStore });
    };
  }, [playback]);

  return (
    <MatchSource value={playback.store}>
      <div className="grid gap-3.5 pb-14 *:min-w-0">
        <Ending
          story={recording.story}
          onReplay={() => {
            if (recording.fixture.classic?.mode === 'replay') playback.play();
            else onTake(AS_IT_WAS);
          }}
          onFresh={() => onTake(freshTake())}
        />
        <MatchCentre />
      </div>
      <Controls playback={playback} />
    </MatchSource>
  );
}

/** One real match. It opens with the line-ups, and then it plays. */
export function ClassicScreen({ id }: { id: string }) {
  const [take, setTake] = useState<Take | null>(null);
  const { data, error, refetch } = useRecording(id, take ?? AS_IT_WAS);
  const tagline = useClassics().data?.find((classic) => classic.id === id)?.tagline;

  const start = (next: Take) => {
    setTake(next);
    window.scrollTo({ top: 0 });
  };

  if (!data && error) {
    const isUnknown = error instanceof ApiError && error.status === 404;
    return (
      <Notice
        fullPage
        mood={isUnknown ? 'lost' : 'hurt'}
        title={isUnknown ? 'No such match' : "The match didn't load"}
        action={
          isUnknown ? (
            <Link href="/matches" className={buttonClass()}>
              See all matches
            </Link>
          ) : (
            <Button onClick={() => void refetch()}>Try again</Button>
          )
        }
      >
        {isUnknown ? 'We have no recording of that one.' : errorText(error)}
      </Notice>
    );
  }
  if (!data) {
    return (
      <div className="grid gap-3.5" aria-busy>
        <span role="status" className="sr-only">
          Loading the match
        </span>
        <Skeleton className="h-110 rounded-[2rem]" />
        <div className="grid gap-3.5 lg:grid-cols-2">
          <Skeleton className="h-72 rounded-card" />
          <Skeleton className="h-72 rounded-card" />
        </div>
      </div>
    );
  }
  if (!take) {
    return (
      <Intro
        fixture={data.fixture}
        story={data.story}
        tagline={tagline}
        onReplay={() => start(AS_IT_WAS)}
        onFresh={() => start(freshTake())}
      />
    );
  }
  return (
    <>
      <h1 className="sr-only">{data.story.title}</h1>
      <Player key={`${take.mode}-${take.seed}`} recording={data} onTake={start} />
    </>
  );
}
