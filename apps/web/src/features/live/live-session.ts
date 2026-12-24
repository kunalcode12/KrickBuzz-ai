import type { FanMessage, LiveMessage } from '@krikbuzz/shared';
import { useCommentator } from '@/features/commentators/choice';
import { LIVE_MATCH, SOCKET_URL } from '@/lib/env';
import { LiveConnection } from './connection';
import { InTheAir } from './in-the-air';
import { receive } from './live-data';
import { loadMatch } from './load-match';
import { saveOfflineCopy } from './offline-copy';
import { liveStore } from './store';

const SLOW_AFTER_MS = 3_500;
const GIVE_UP_AFTER_MS = 90_000;
const RETRY_MS = 3_000;

export interface LiveSession {
  /** Try again right now instead of waiting for the next automatic attempt. */
  retry: () => void;
  /** False when there is no connection to send it over. */
  send: (message: FanMessage) => boolean;
  stop: () => void;
}

/**
 * Loads the match once, then follows it over the socket. Whenever the two stop fitting together
 * (we were away too long, or a new game began meanwhile) it loads the match again and carries on.
 */
export function startLiveSession(onMessage: (message: LiveMessage) => void): LiveSession {
  const stopped = new AbortController();
  let loading = false;
  let wakeUp = () => {};

  const connection = new LiveConnection({
    url: () => {
      const since = liveStore.getState().data?.match.lastSeq ?? 0;
      const { voice } = useCommentator.getState();
      return `${SOCKET_URL}?matchId=${LIVE_MATCH}&since=${since}&voice=${voice}`;
    },
    onStatus: (status) => liveStore.setState({ connection: status }),
    onMessage: (message) => inTheAir.take(message),
  });

  const inTheAir = new InTheAir(
    (message) => {
      const { bowl, data } = liveStore.getState();
      const isNew = message.type === 'ball' && data && message.seq > data.catchingUpTo;
      return isNew && bowl ? bowl(message) : 0;
    },
    (message) => {
      const { data } = liveStore.getState();
      if (!data) return;
      const next = receive(data, message);
      if (next === 'stale') {
        void load();
        return;
      }
      liveStore.setState(message.type === 'ball' ? { data: next, savedAt: null } : { data: next });
      if (message.type === 'over') keepOfflineCopy();
      onMessage(message);
    },
  );

  const keepOfflineCopy = () => {
    const { data, savedAt } = liveStore.getState();
    // Fails when the device is full, and then there is simply nothing to show offline.
    if (data && !savedAt) saveOfflineCopy(data).catch(() => {});
  };

  const pause = (ms: number) =>
    new Promise<void>((resolve) => {
      const timer = setTimeout(resolve, ms);
      wakeUp = () => {
        clearTimeout(timer);
        resolve();
      };
    });

  async function load(): Promise<void> {
    if (loading) return;
    loading = true;
    connection.stop();
    inTheAir.clear();
    const startedAt = Date.now();
    const slow = setTimeout(() => liveStore.setState({ slow: true }), SLOW_AFTER_MS);

    while (!stopped.signal.aborted) {
      try {
        const { snapshot, savedAt } = await loadMatch(stopped.signal);
        liveStore.getState().load(snapshot, savedAt);
        connection.start();
        break;
      } catch {
        if (stopped.signal.aborted) break;
        const { data } = liveStore.getState();
        const waited = Date.now() - startedAt;
        if (data) liveStore.setState({ connection: 'reconnecting' });
        else if (waited > GIVE_UP_AFTER_MS || !navigator.onLine)
          liveStore.setState({ phase: 'failed' });
        await pause(RETRY_MS);
      }
    }
    clearTimeout(slow);
    loading = false;
  }

  const wake = () => {
    wakeUp();
    connection.wake();
  };
  const onVisible = () => {
    if (document.visibilityState === 'visible') wake();
    else keepOfflineCopy();
  };
  window.addEventListener('online', wake);
  window.addEventListener('pageshow', wake);
  document.addEventListener('visibilitychange', onVisible);
  // The server has more lines written for the character that most fans listen to.
  const stopTelling = useCommentator.subscribe(({ voice }, before) => {
    if (voice !== before.voice) connection.send({ type: 'voice', voice });
  });
  void load();

  return {
    retry: () => {
      if (!liveStore.getState().data) liveStore.setState({ phase: 'loading' });
      wake();
    },
    send: (message) => connection.send(message),
    stop: () => {
      stopped.abort();
      stopTelling();
      wakeUp();
      connection.stop();
      inTheAir.clear();
      window.removeEventListener('online', wake);
      window.removeEventListener('pageshow', wake);
      document.removeEventListener('visibilitychange', onVisible);
    },
  };
}
