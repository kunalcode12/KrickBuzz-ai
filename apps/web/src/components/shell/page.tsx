import Link from 'next/link';
import { ViewTransition, type ReactNode } from 'react';
import { cn } from '@/lib/cn';

interface PageProps {
  children: ReactNode;
  className?: string;
  /** Screens with their own bar at the bottom need no room for the floating one. */
  withDock?: boolean;
}

const Footer = () => (
  <footer className="px-1 pt-9 pb-2 text-center text-sm text-muted">
    Real matches from Cricsheet, photos from Wikimedia Commons.{' '}
    <Link
      href="/credits"
      className="inline-block py-1 font-medium text-text underline decoration-current/30 decoration-2 underline-offset-4 hover:decoration-current"
    >
      All credits
    </Link>
  </footer>
);

/** Wraps every page, so that one fades out while the next one slides in. */
export function Page({ children, className, withDock = true }: PageProps) {
  return (
    <ViewTransition enter="page" exit="page" default="none">
      <div className={cn(withDock && 'pb-32 lg:pb-4', className)}>
        {children}
        {withDock && <Footer />}
      </div>
    </ViewTransition>
  );
}
