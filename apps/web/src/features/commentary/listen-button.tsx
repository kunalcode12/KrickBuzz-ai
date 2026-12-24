'use client';

import { Volume2, VolumeX } from 'lucide-react';
import { useCommentator } from '@/features/commentators/choice';
import { toggleCommentator } from '@/features/commentators/commentator';
import { cn } from '@/lib/cn';

/** Turns the spoken commentary on and off. It sits on the light card of the commentator. */
export function ListenButton({ className }: { className?: string }) {
  const on = useCommentator((s) => s.on);
  const Icon = on ? Volume2 : VolumeX;
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={toggleCommentator}
      className={cn(
        'inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full px-4 font-medium transition-colors active:scale-[0.97]',
        on ? 'bg-ink text-white' : 'bg-white/60 text-ink hover:bg-white',
        className,
      )}
    >
      <Icon className="size-4.5" aria-hidden />
      Listen
    </button>
  );
}
