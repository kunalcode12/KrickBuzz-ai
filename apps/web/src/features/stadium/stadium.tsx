'use client';

import { useEffect, useRef, useState } from 'react';
import { useIsDark } from '@/components/shell/theme';
import { Button } from '@/components/ui/button';
import { Notice } from '@/components/ui/notice';
import { FloatingEmoji } from '@/features/cheering/floating';
import { useMatchSource } from '@/features/live/store';
import { setView } from '@/features/match-centre/view';
import { cn } from '@/lib/cn';
import { useMediaQuery } from '@/lib/hooks';
import { useFullScreen } from './full-screen';
import { Hud } from './hud';
import { DAY, NIGHT } from './look';
import { Scene } from './scene';
import { Show } from './show';

/** From this width on the score and the commentary sit in the corners and cover nothing. */
const WIDE = 768;
/** A phone takes the picture away when it needs the memory. After that it is drawn from new. */
const MOST_RESTARTS = 3;

/** How much of the picture is covered at the top and at the bottom, in pixels. */
function covered(width: number, isFull: boolean, isReplay: boolean): [top: number, bottom: number] {
  if (width >= WIDE) return [0, 0];
  if (!isFull) return [84, 118];
  return [150, isReplay ? 290 : 190];
}

function Unavailable({ className }: { className?: string }) {
  return (
    <div className={cn('grid content-center bg-card', className)}>
      <Notice
        mood="asleep"
        title="No stadium on this device"
        action={<Button onClick={() => setView('score')}>Back to the scoreboard</Button>}
      >
        It needs 3D graphics, and this browser has none or has them switched off.
      </Notice>
    </div>
  );
}

/** The match as a small game in a full stadium, with the score and the commentary on top. */
export function Stadium({ className }: { className?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const source = useMatchSource();
  const look = useIsDark() ? NIGHT : DAY;
  const isStill = useMediaQuery('(prefers-reduced-motion: reduce)');
  const { isFull, toggle } = useFullScreen();
  const full = useRef(isFull);
  const [restarts, setRestarts] = useState(0);
  const [isBroken, setIsBroken] = useState(false);

  useEffect(() => {
    full.current = isFull;
  }, [isFull]);

  useEffect(() => {
    const element = box.current;
    if (!element) return;
    const canvas = document.createElement('canvas');
    canvas.className = 'absolute inset-0 size-full';
    canvas.ariaHidden = 'true';
    element.append(canvas);

    let scene: Scene;
    try {
      scene = new Scene(canvas, {
        look,
        font: getComputedStyle(element).getPropertyValue('--font-saira') || 'sans-serif',
        isStill,
        isSmall: Math.min(screen.width, screen.height) < 600,
      });
    } catch {
      canvas.remove();
      const tell = setTimeout(() => setIsBroken(true));
      return () => clearTimeout(tell);
    }
    const show = new Show(scene, source);

    const resize = new ResizeObserver(() => {
      const { clientWidth, clientHeight } = element;
      if (clientWidth && clientHeight)
        scene.resize(
          clientWidth,
          clientHeight,
          ...covered(clientWidth, full.current, source.getState().kind === 'replay'),
        );
    });
    resize.observe(element);

    let isInView = true;
    const watch = () => {
      show.setWatched(isInView && !document.hidden);
      show.setHidden(document.hidden);
    };
    const inView = new IntersectionObserver(([entry]) => {
      isInView = entry!.isIntersecting;
      watch();
    });
    inView.observe(element);
    document.addEventListener('visibilitychange', watch);

    const onLost = (event: Event) => {
      event.preventDefault();
      setRestarts((count) => count + 1);
    };
    canvas.addEventListener('webglcontextlost', onLost);

    return () => {
      canvas.removeEventListener('webglcontextlost', onLost);
      document.removeEventListener('visibilitychange', watch);
      inView.disconnect();
      resize.disconnect();
      show.stop();
      scene.dispose();
      canvas.remove();
    };
  }, [source, look, isStill, restarts]);

  if (isBroken || restarts > MOST_RESTARTS) return <Unavailable className={className} />;
  return (
    <div
      data-lenis-prevent={isFull || undefined}
      className={cn(
        '@container overflow-hidden',
        isFull ? 'fixed inset-0 z-40' : cn('relative isolate', className),
      )}
      style={{ background: look.sky }}
    >
      <div ref={box} className="absolute inset-0" />
      <FloatingEmoji />
      <Hud isFull={isFull} onFull={toggle} />
    </div>
  );
}
