import { currentInnings, type Ball } from '@krikbuzz/shared';
import { createContext, useContext } from 'react';
import { create, createStore, useStore, type StoreApi } from 'zustand';
import type { ConnectionStatus } from './connection';
import { fromSnapshot, type LiveData, type LiveSnapshot } from './live-data';

export interface LiveStore {
  /** A replay is played by this browser alone. Everything else is the match everybody is watching. */
  kind: 'live' | 'replay';
  /** "failed" means there is nothing to show yet and the server is not answering. */
  phase: 'loading' | 'ready' | 'failed';
  /** The first answer is taking long, so the server is most likely waking up. */
  slow: boolean;
  connection: ConnectionStatus;
  /** Set while the screen shows a copy saved on this device instead of the live match. */
  savedAt: string | null;
  data: LiveData | null;
  /** How fast the match goes. A replay can be sped up, and 0 means that it is paused. */
  pace: number;
  /**
   * Set by the stadium while it is on screen. It bowls the ball and says how many milliseconds the
   * score has to wait, so that nothing is given away before the ball has landed.
   */
  bowl: ((ball: Ball) => number) | null;
  load: (snapshot: LiveSnapshot, savedAt: string | null) => void;
}

export const createMatchStore = (kind: LiveStore['kind']) =>
  createStore<LiveStore>()((set) => ({
    kind,
    phase: 'loading',
    slow: false,
    connection: 'connecting',
    savedAt: null,
    data: null,
    pace: 1,
    bowl: null,
    load: (snapshot, savedAt) =>
      set(({ data }) => ({
        phase: 'ready',
        slow: false,
        savedAt,
        data: fromSnapshot(snapshot, data),
      })),
  }));

/** The one match that everybody sees. */
export const liveStore = createMatchStore('live');

/** The match that is read out loud and announced to screen readers. A replay takes over here. */
export const useOnStage = create<{ store: StoreApi<LiveStore> }>()(() => ({ store: liveStore }));

/** Which match the components below it are showing. A replay page puts its own store here. */
export const MatchSource = createContext<StoreApi<LiveStore>>(liveStore);

export const useMatchSource = () => useContext(MatchSource);

export function useLive<T>(selector: (state: LiveStore) => T): T {
  return useStore(useMatchSource(), selector);
}

export const useMatch = () => useLive((s) => s.data?.match ?? null);

export const useCurrentInnings = () =>
  useLive((s) => (s.data ? currentInnings(s.data.match) : null));
