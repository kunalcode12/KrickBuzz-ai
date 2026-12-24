import { useSyncExternalStore } from 'react';
import { flushSync } from 'react-dom';
import { THEME_KEY } from './theme-script';

export type Theme = 'light' | 'dark' | 'system';

const listeners = new Set<() => void>();

const readTheme = (): Theme => {
  const { theme } = document.documentElement.dataset;
  return theme === 'light' || theme === 'dark' ? theme : 'system';
};

const isDark = (theme: Theme) =>
  theme === 'dark' ||
  (theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);

function apply(theme: Theme): void {
  const root = document.documentElement;
  if (theme === 'system') delete root.dataset.theme;
  else root.dataset.theme = theme;
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    // Private windows may refuse storage. The choice then lasts until the page is closed.
  }
  listeners.forEach((listener) => listener());
}

/** Switches the theme. Where the browser can, the new one opens as a circle around `from`. */
export function setTheme(theme: Theme, from?: Element): void {
  const root = document.documentElement;
  const looksTheSame = isDark(theme) === isDark(readTheme());
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!from || looksTheSame || calm || !document.startViewTransition) return apply(theme);

  const box = from.getBoundingClientRect();
  root.style.setProperty('--from-x', `${box.x + box.width / 2}px`);
  root.style.setProperty('--from-y', `${box.y + box.height / 2}px`);
  root.classList.add('theme-change');
  const transition = document.startViewTransition(() => flushSync(() => apply(theme)));
  void transition.finished.finally(() => root.classList.remove('theme-change'));
}

const subscribe = (listener: () => void) => {
  const system = window.matchMedia('(prefers-color-scheme: dark)');
  listeners.add(listener);
  system.addEventListener('change', listener);
  return () => {
    listeners.delete(listener);
    system.removeEventListener('change', listener);
  };
};

export const useTheme = (): Theme => useSyncExternalStore(subscribe, readTheme, () => 'system');

export const useIsDark = (): boolean =>
  useSyncExternalStore(
    subscribe,
    () => isDark(readTheme()),
    () => false,
  );
