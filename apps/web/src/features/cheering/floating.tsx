'use client';

import type { Emoji } from '@krikbuzz/shared';
import { create } from 'zustand';
import { cn } from '@/lib/cn';

interface Floating {
  id: number;
  emoji: Emoji;
  /** Percent from the left edge. */
  left: number;
  size: number;
  delay: number;
}

/** A crowd throws hundreds. The screen stays readable, and the phone cool, with a handful. */
const MOST_AT_ONCE = 16;
const MOST_PER_MESSAGE = 5;

export const useFloating = create<{ items: Floating[] }>()(() => ({ items: [] }));
let nextId = 1;

export function float(emoji: Emoji, count = 1): void {
  if (document.hidden) return;
  const added = Array.from({ length: Math.min(count, MOST_PER_MESSAGE) }, (_, i) => ({
    id: nextId++,
    emoji,
    left: 6 + Math.random() * 86,
    size: 1.4 + Math.random() * 1.1,
    delay: i * 0.12,
  }));
  useFloating.setState(({ items }) => ({ items: [...items, ...added].slice(-MOST_AT_ONCE) }));
}

const remove = (id: number) =>
  useFloating.setState(({ items }) => ({ items: items.filter((item) => item.id !== id) }));

/** Emoji rising over whatever box this is put into. */
export function FloatingEmoji({ className }: { className?: string }) {
  const items = useFloating((s) => s.items);
  return (
    <div
      aria-hidden
      className={cn(
        'pointer-events-none absolute inset-0 z-20 [container-type:size] overflow-hidden motion-reduce:hidden',
        className,
      )}
    >
      {items.map(({ id, emoji, left, size, delay }) => (
        <span
          key={id}
          onAnimationEnd={() => remove(id)}
          className="absolute bottom-0 animate-[float-up_2.4s_ease-out_both] leading-none"
          style={{ left: `${left}%`, fontSize: `${size}rem`, animationDelay: `${delay}s` }}
        >
          {emoji}
        </span>
      ))}
    </div>
  );
}
