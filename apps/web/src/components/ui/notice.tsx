import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { Buddy, type Mood } from './buddy';

interface NoticeProps {
  mood: Mood;
  title: string;
  children?: ReactNode;
  action?: ReactNode;
  /** The notice is all there is on the page, so its title is the title of the page. */
  fullPage?: boolean;
}

/** Fills the space when there is nothing to show, and says what to do about it. */
export function Notice({ mood, title, children, action, fullPage = false }: NoticeProps) {
  const Title = fullPage ? 'h1' : 'h2';
  return (
    <div
      className={cn(
        'grid animate-rise justify-items-center gap-3 px-6 py-10 text-center',
        fullPage && 'min-h-[70dvh] content-center',
      )}
    >
      <Buddy mood={mood} />
      <Title className="mt-1 text-2xl">{title}</Title>
      {children && <p className="max-w-[36ch] text-muted">{children}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}
