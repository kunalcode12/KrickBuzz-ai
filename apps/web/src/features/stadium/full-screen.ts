import { useCallback, useEffect } from 'react';
import { useStadium } from './settings';

/** Keeps the phone from going dark while nobody touches it. Not every browser can do that. */
function stayAwake(): () => void {
  let lock: WakeLockSentinel | undefined;
  let isDone = false;
  const ask = () => {
    if (document.visibilityState !== 'visible') return;
    // Refused when the battery is low, and then the screen simply goes dark as usual.
    navigator.wakeLock?.request('screen').then(
      (granted) => {
        lock = granted;
        if (isDone) void granted.release();
      },
      () => {},
    );
  };
  ask();
  // The lock is lost whenever the page is in the background.
  document.addEventListener('visibilitychange', ask);
  return () => {
    isDone = true;
    document.removeEventListener('visibilitychange', ask);
    void lock?.release().catch(() => {});
  };
}

/**
 * Lets one box fill the screen. The whole page goes full screen and the box covers it, so that
 * messages and sheets can still open on top. An iPhone does not let a page hide its bars. There the
 * box simply fills the page.
 */
export function useFullScreen(): { isFull: boolean; toggle: () => void } {
  const isFull = useStadium((s) => s.isFull);

  useEffect(() => {
    if (!isFull) return;
    const close = () => useStadium.setState({ isFull: false });
    const onChange = () => {
      if (!document.fullscreenElement) close();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !document.querySelector('dialog[open]')) close();
    };
    const root = document.documentElement;
    root.style.overflow = 'hidden';
    document.addEventListener('fullscreenchange', onChange);
    document.addEventListener('keydown', onKey);
    const sleep = stayAwake();
    return () => {
      sleep();
      root.style.overflow = '';
      document.removeEventListener('fullscreenchange', onChange);
      document.removeEventListener('keydown', onKey);
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
      // The stadium may have been left as a whole, with the button for the scoreboard.
      close();
    };
  }, [isFull]);

  const toggle = useCallback(() => {
    // This has to happen right inside the tap, or the browser says no.
    if (!isFull)
      void document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }).catch(() => {});
    useStadium.setState({ isFull: !isFull });
  }, [isFull]);

  return { isFull, toggle };
}
