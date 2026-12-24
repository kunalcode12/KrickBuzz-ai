'use client';

import { useShallow } from 'zustand/react/shallow';
import { useLive } from '@/features/live/store';
import { cn } from '@/lib/cn';
import { useOnline } from '@/lib/hooks';

function useStatus(): { text: string; isLive: boolean } {
  const { kind, connection, savedAt, pace } = useLive(
    useShallow(({ kind, connection, savedAt, pace }) => ({ kind, connection, savedAt, pace })),
  );
  const online = useOnline();
  if (kind === 'replay') return { text: pace === 0 ? 'Paused' : 'Replay', isLive: false };
  if (connection === 'live' && !savedAt) return { text: 'Live', isLive: true };
  if (!online) return { text: 'Offline', isLive: false };
  return {
    text: connection === 'reconnecting' ? 'Reconnecting' : 'Connecting',
    isLive: false,
  };
}

export function StatusPill({ className }: { className?: string }) {
  const { text, isLive } = useStatus();
  return (
    <span
      className={cn(
        'inline-flex items-center gap-2 rounded-full bg-ink py-1.5 pr-3 pl-2.5 font-medium text-white',
        className,
      )}
    >
      <span
        aria-hidden
        className={cn('size-2 rounded-full', isLive ? 'animate-live bg-coral' : 'bg-butter')}
      />
      {text}
    </span>
  );
}

/** Shown under the score when the numbers come from a copy saved on this device. */
export function SavedCopyNote() {
  const savedAt = useLive((s) => s.savedAt);
  if (!savedAt) return null;
  const time = new Date(savedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  return (
    <p className="rounded-2xl bg-ink/90 px-3.5 py-2 text-sm font-medium text-white">
      Saved copy from {time}. It updates itself once you are back online.
    </p>
  );
}
