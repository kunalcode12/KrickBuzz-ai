'use client';

import { Button } from '@/components/ui/button';
import { Notice } from '@/components/ui/notice';
import { retryLive } from '@/features/live/current-session';
import { useOnline } from '@/lib/hooks';

/** Shown when there is no match to display, not even a saved one. It keeps trying by itself. */
export function LiveUnavailable() {
  const online = useOnline();
  return (
    <div className="grid min-h-[60dvh] content-center">
      <Notice
        mood={online ? 'hurt' : 'lost'}
        title={online ? "The match isn't loading" : "You're offline"}
        action={<Button onClick={retryLive}>Try again</Button>}
      >
        {online
          ? 'The server is not answering. We keep trying, and the score appears as soon as it does.'
          : 'Once you have opened the match online, the scorecard stays available without a connection.'}
      </Notice>
    </div>
  );
}
