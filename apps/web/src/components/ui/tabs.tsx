'use client';

import type { KeyboardEvent } from 'react';
import { cn } from '@/lib/cn';

interface TabsProps<T extends string> {
  label: string;
  options: readonly { value: T; label: string; dot?: boolean }[];
  value: T;
  onChange: (value: T) => void;
  className?: string;
}

/** What every set of tabs shares: the left and right arrow keys, and one stop for the Tab key. */
function useTabs<T extends string>({ label, options, value, onChange }: TabsProps<T>) {
  const index = Math.max(
    0,
    options.findIndex((option) => option.value === value),
  );
  const list = {
    role: 'tablist',
    'aria-label': label,
    onKeyDown: (event: KeyboardEvent<HTMLDivElement>) => {
      const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
      if (!step) return;
      event.preventDefault();
      const next = (index + step + options.length) % options.length;
      onChange(options[next]!.value);
      event.currentTarget.querySelectorAll<HTMLElement>('[role=tab]')[next]!.focus();
    },
  };
  const tab = (option: T) => ({
    type: 'button' as const,
    role: 'tab',
    'aria-selected': option === value,
    tabIndex: option === value ? 0 : -1,
    onClick: () => onChange(option),
  });
  return { index, list, tab };
}

/** What the bar lies on: a card, the page itself, or a dark picture. */
const TONES = {
  card: {
    bar: 'bg-sunken',
    thumb: 'bg-raised',
    on: 'text-text',
    off: 'text-muted hover:text-text',
  },
  page: { bar: 'bg-card', thumb: 'bg-text', on: 'text-page', off: 'text-muted hover:text-text' },
  picture: {
    bar: 'bg-ink/85',
    thumb: 'bg-white',
    on: 'text-ink',
    off: 'text-white/75 hover:text-white',
  },
} as const;

/** Tabs in one bar, with a thumb that slides to the chosen one. */
export function Segmented<T extends string>(props: TabsProps<T> & { tone?: keyof typeof TONES }) {
  const { options, value, className } = props;
  const tone = TONES[props.tone ?? 'card'];
  const { index, list, tab } = useTabs(props);
  return (
    <div
      {...list}
      className={cn('relative grid rounded-full p-1', tone.bar, className)}
      style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
    >
      <span
        aria-hidden
        className={cn(
          'absolute inset-y-1 left-1 rounded-full transition-[translate] duration-400 ease-soft',
          tone.thumb,
        )}
        style={{
          width: `calc((100% - 0.5rem) / ${options.length})`,
          translate: `${index * 100}% 0`,
        }}
      />
      {options.map((option) => (
        <button
          key={option.value}
          {...tab(option.value)}
          className={cn(
            'relative min-h-9.5 rounded-full px-1 font-medium whitespace-nowrap transition-colors',
            option.value === value ? tone.on : tone.off,
          )}
        >
          {option.label}
          {option.dot && (
            <span className="absolute top-2 ml-1 inline-block size-2 rounded-full bg-coral">
              <span className="sr-only">new</span>
            </span>
          )}
        </button>
      ))}
    </div>
  );
}

/** Tabs as separate pills. */
export function PillTabs<T extends string>(props: TabsProps<T>) {
  const { options, value, className } = props;
  const { list, tab } = useTabs(props);
  return (
    <div {...list} className={cn('flex gap-1.5', className)}>
      {options.map((option) => (
        <button
          key={option.value}
          {...tab(option.value)}
          className={cn(
            'min-h-11 rounded-full px-4 font-medium whitespace-nowrap transition-[color,background-color,scale] duration-300 active:scale-[0.97]',
            option.value === value ? 'bg-text text-page' : 'bg-card text-muted hover:text-text',
          )}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
