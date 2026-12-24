'use client';

import { cn } from '@/lib/cn';
import { useToasts } from './toast';

const TONES = {
  plain: 'bg-ink text-white',
  good: 'bg-butter text-ink',
  bad: 'bg-coral text-ink',
} as const;

export function Toaster() {
  const { toasts, dismiss } = useToasts();
  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 top-[max(0.75rem,env(safe-area-inset-top))] z-50 grid justify-items-center gap-2 px-4"
    >
      {toasts.map((item) => (
        <button
          key={item.id}
          type="button"
          onClick={() => dismiss(item.id)}
          className={cn(
            'pointer-events-auto max-w-md animate-pop rounded-full px-5 py-3 text-left font-medium shadow-xl shadow-black/15',
            TONES[item.tone],
          )}
        >
          {item.text}
        </button>
      ))}
    </div>
  );
}
