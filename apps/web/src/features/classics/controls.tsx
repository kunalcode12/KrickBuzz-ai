'use client';

import { ChevronsRight, Pause, Play, SkipBack, SkipForward } from 'lucide-react';
import type { ReactNode } from 'react';
import { useStore } from 'zustand';
import { useStadium } from '@/features/stadium/settings';
import { cn } from '@/lib/cn';
import { SPEEDS, type Playback } from './playback';

interface ControlProps {
  label: string;
  onClick: () => void;
  className?: string;
  children: ReactNode;
}

const Control = ({ label, onClick, className, children }: ControlProps) => (
  <button
    type="button"
    aria-label={label}
    title={label}
    onClick={onClick}
    className={cn(
      'grid size-11 shrink-0 place-items-center rounded-full transition-[background-color,color,scale] hover:bg-white/12 hover:text-white focus-visible:outline-white active:scale-90',
      className,
    )}
  >
    {children}
  </button>
);

/**
 * Floats at the bottom, where a phone has its navigation on the other pages. It stays there while
 * the stadium fills the screen, and moves to a corner when the phone is held sideways.
 */
export function Controls({ playback }: { playback: Playback }) {
  const { playing, speed } = useStore(playback.state);
  // The over follows from the ball, so this has to be read whenever that one changes.
  const over = useStore(playback.state, () => playback.over);
  const isOver = useStore(playback.state, () => playback.isOver);
  const nextSpeed = SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length]!;
  const isFull = useStadium((s) => s.isFull);

  return (
    <div
      role="group"
      aria-label="Playback"
      className={cn(
        'fixed bottom-[max(1rem,env(safe-area-inset-bottom))] left-1/2 w-[min(calc(100vw-1.75rem),34rem)] -translate-x-1/2 animate-rise rounded-[1.9rem] bg-dock px-3 pt-2 pb-2 text-dock-text shadow-lg shadow-black/20',
        isFull
          ? 'z-41 flat:right-[max(1rem,env(safe-area-inset-right))] flat:left-auto flat:w-88 flat:translate-x-0 flat:py-1'
          : 'z-30',
      )}
    >
      <div className={cn('figures flex items-center gap-3 px-2 text-sm', isFull && 'flat:hidden')}>
        <span className="w-24 shrink-0">
          {over < 20 ? '1st innings' : '2nd innings'}
          <span className="sr-only">, </span>
        </span>
        <input
          type="range"
          min={0}
          max={40}
          value={over}
          aria-label="Over"
          aria-valuetext={`Over ${(over % 20) + 1} of the ${over < 20 ? 'first' : 'second'} innings`}
          onChange={(event) => playback.goToOver(Number(event.target.value))}
          className="h-7 min-w-0 flex-1 cursor-pointer rounded-full accent-coral"
        />
        <span className="w-16 shrink-0 text-right">over {Math.min(20, (over % 20) + 1)}</span>
      </div>
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => playback.setSpeed(nextSpeed)}
          aria-label={`Speed: ${speed} times. Change it to ${nextSpeed}`}
          className="figures h-11 w-14 rounded-full font-semibold text-white transition-colors hover:bg-white/12 focus-visible:outline-white"
        >
          {speed}×
        </button>
        <Control label="Back an over" onClick={() => playback.lastOver()}>
          <SkipBack className="size-5" />
        </Control>
        <Control
          label={isOver ? 'Watch it again' : playing ? 'Pause' : 'Play'}
          onClick={() => playback.toggle()}
          className="size-13 bg-ice text-ink hover:bg-white hover:text-ink"
        >
          {playing ? (
            <Pause className="size-6 fill-current" />
          ) : (
            <Play className="ml-0.5 size-6 fill-current" />
          )}
        </Control>
        <Control label="Forward an over" onClick={() => playback.nextOver()}>
          <SkipForward className="size-5" />
        </Control>
        <button
          type="button"
          onClick={() => playback.goToNextWicket()}
          aria-label="Go to the next wicket"
          title="Go to the next wicket"
          className="display flex h-11 w-14 items-center justify-center rounded-full text-lg text-coral transition-colors hover:bg-white/12 focus-visible:outline-white"
        >
          W<ChevronsRight className="size-4.5" aria-hidden />
        </button>
      </div>
    </div>
  );
}
