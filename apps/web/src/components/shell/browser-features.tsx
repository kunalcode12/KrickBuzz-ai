'use client';

import { useEffect } from 'react';
import { restoreAlerts } from '@/features/alerts/alerts';
import { watchInstallOffer } from '@/features/install/install';

/** Smooth wheel scrolling for a mouse. Phones and trackpads already scroll well by themselves. */
function useSmoothScroll(): void {
  useEffect(() => {
    const wanted = window.matchMedia(
      '(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)',
    ).matches;
    if (!wanted) return;
    let destroy = () => {};
    let cancelled = false;
    void import('lenis').then(({ default: Lenis }) => {
      if (cancelled) return;
      const lenis = new Lenis({ autoRaf: true, lerp: 0.13 });
      destroy = () => lenis.destroy();
    });
    return () => {
      cancelled = true;
      destroy();
    };
  }, []);
}

/** One that is left over from a production build on this port would keep showing old files. */
async function removeServiceWorkers(): Promise<void> {
  const registrations = await navigator.serviceWorker.getRegistrations();
  await Promise.all(registrations.map((registration) => registration.unregister()));
}

/** The service worker is what makes the app open offline and show wicket alerts. */
function useServiceWorker(): void {
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    if (process.env.NODE_ENV !== 'production') {
      void removeServiceWorkers();
      return;
    }
    const register = () => {
      navigator.serviceWorker
        .register(`/sw.js?build=${process.env.NEXT_PUBLIC_BUILD}`, { updateViaCache: 'none' })
        .then(restoreAlerts)
        .catch(() => {
          // Everything else works without it, so this is no reason to bother the fan.
        });
    };
    // It starts by downloading files for later, and that must not slow down the page itself.
    if (document.readyState === 'complete') register();
    else window.addEventListener('load', register, { once: true });
    return () => window.removeEventListener('load', register);
  }, []);
}

export function BrowserFeatures() {
  useSmoothScroll();
  useServiceWorker();
  useEffect(watchInstallOffer, []);
  return null;
}
