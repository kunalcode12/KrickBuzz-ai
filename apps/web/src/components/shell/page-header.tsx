'use client';

import { ArrowLeft } from 'lucide-react';
import type { Route } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { buttonClass } from '@/components/ui/button';

interface PageHeaderProps {
  title: string;
  /** Where the back arrow goes. It is only shown on phones. */
  back?: Route;
  icon?: ReactNode;
  children?: ReactNode;
}

/** For a page whose title is part of the page itself. */
export const BackLink = ({ href, children }: { href: Route; children: ReactNode }) => (
  <Link
    href={href}
    className="my-1.5 inline-flex min-h-11 items-center gap-2 rounded-full pr-3 font-medium text-muted transition-colors hover:text-text"
  >
    <ArrowLeft className="size-5" aria-hidden />
    {children}
  </Link>
);

export function PageHeader({ title, back = '/', icon, children }: PageHeaderProps) {
  return (
    <header className="grid min-h-11 grid-cols-[2.75rem_1fr_auto] items-center gap-3 py-2.5 lg:flex lg:justify-between lg:py-1">
      <Link
        href={back}
        aria-label="Back"
        className={buttonClass('solid', 'size-11 min-h-0 bg-card px-0 text-text lg:hidden')}
      >
        <ArrowLeft className="size-5" />
      </Link>
      <h1 className="flex items-center gap-2.5 text-2xl lg:text-4xl">
        {icon}
        {title}
      </h1>
      <div className="flex min-w-11 items-center justify-end gap-2">{children}</div>
    </header>
  );
}
