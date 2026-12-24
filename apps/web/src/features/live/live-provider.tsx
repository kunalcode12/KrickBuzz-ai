'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { setSession } from './current-session';
import { startLiveSession } from './live-session';
import { createReactions } from './reactions';

/** Holds the one live connection of the whole app. Pages only read from the store. */
export function LiveProvider() {
  const queryClient = useQueryClient();
  useEffect(() => {
    const session = startLiveSession(createReactions(queryClient));
    setSession(session);
    return () => {
      session.stop();
      setSession(null);
    };
  }, [queryClient]);
  return null;
}
