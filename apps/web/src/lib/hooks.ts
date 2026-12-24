import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type RefObject,
} from 'react';

/** True while the media query matches. The page built on the server always assumes a phone. */
export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const list = window.matchMedia(query);
      list.addEventListener('change', onChange);
      return () => list.removeEventListener('change', onChange);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}

export const useIsWide = () => useMediaQuery('(min-width: 64rem)');

export function useOnline(): boolean {
  return useSyncExternalStore(
    (onChange) => {
      window.addEventListener('online', onChange);
      window.addEventListener('offline', onChange);
      return () => {
        window.removeEventListener('online', onChange);
        window.removeEventListener('offline', onChange);
      };
    },
    () => navigator.onLine,
    () => true,
  );
}

/** The size of an element in pixels, kept up to date. Charts are drawn to this. */
export function useSize<T extends HTMLElement>(): [RefObject<T | null>, number, number] {
  const ref = useRef<T>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry!.contentRect;
      setSize({ width: Math.round(width), height: Math.round(height) });
    });
    observer.observe(ref.current!);
    return () => observer.disconnect();
  }, []);
  return [ref, size.width, size.height];
}

/** This close to the end counts as reading the newest messages. */
const NEAR_END = 120;

/**
 * Keeps the end of a conversation in view while it grows, unless the reader has scrolled up. Give
 * the scrolling box and the content inside it the two refs.
 */
export function useStickToEnd() {
  const box = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const position = useRef({ atEnd: true, height: 0, holdPlace: false });
  const [isAway, setIsAway] = useState(false);

  useLayoutEffect(() => {
    const element = box.current!;
    const follow = new ResizeObserver(() => {
      const now = position.current;
      if (now.holdPlace) {
        element.scrollTop += element.scrollHeight - now.height;
        now.holdPlace = false;
      } else if (now.atEnd) {
        element.scrollTop = element.scrollHeight;
      }
      now.height = element.scrollHeight;
    });
    const onScroll = () => {
      const { scrollTop, scrollHeight, clientHeight } = element;
      position.current.atEnd = scrollHeight - scrollTop - clientHeight < NEAR_END;
      setIsAway(!position.current.atEnd);
    };
    follow.observe(element);
    follow.observe(content.current!);
    element.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      follow.disconnect();
      element.removeEventListener('scroll', onScroll);
    };
  }, []);

  const jumpToEnd = useCallback(() => {
    position.current.atEnd = true;
    box.current?.scrollTo({ top: box.current.scrollHeight, behavior: 'smooth' });
  }, []);

  /** Call this before adding something at the top, so what is being read does not move. */
  const holdPlace = useCallback(() => {
    position.current.holdPlace = true;
  }, []);

  return { box, content, isAway, jumpToEnd, holdPlace };
}

/** Counts down to zero, once a second. Used after a rate limit. */
export function useCountdown(): [number, (seconds: number) => void] {
  const [left, setLeft] = useState(0);
  useEffect(() => {
    if (left <= 0) return;
    const timer = setTimeout(() => setLeft(left - 1), 1_000);
    return () => clearTimeout(timer);
  }, [left]);
  return [left, setLeft];
}
