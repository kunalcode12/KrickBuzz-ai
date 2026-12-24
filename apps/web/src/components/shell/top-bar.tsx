'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { LogoMark } from '@/components/ui/logo';
import { cn } from '@/lib/cn';
import { HeaderActions } from './header-actions';
import { isActive, TOP_NAV } from './navigation';

/** On a phone only the home page shows this. The other pages have a header with a back button. */
export function TopBar() {
  const pathname = usePathname();
  return (
    <header
      className={cn(
        'z-30 grid grid-cols-[1fr_auto] items-center gap-4 py-2.5 lg:sticky lg:top-0 lg:-mx-6 lg:grid-cols-[1fr_auto_1fr] lg:bg-page/85 lg:px-6 lg:py-3 lg:backdrop-blur-md',
        pathname !== '/' && 'hidden lg:grid',
      )}
    >
      <Link
        href="/"
        className="display flex items-center gap-2.5 justify-self-start text-[1.35rem]"
      >
        <LogoMark className="size-8" />
        Krikbuzz
      </Link>
      <nav aria-label="Main" className="hidden rounded-full bg-card p-1.5 lg:flex">
        {TOP_NAV.map(({ href, label }) => {
          const active = isActive(href, pathname);
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'rounded-full px-4.5 py-2.5 font-medium transition-colors duration-300',
                active ? 'bg-text text-page' : 'text-muted hover:text-text',
              )}
            >
              {label}
            </Link>
          );
        })}
      </nav>
      <div className="justify-self-end">
        <HeaderActions />
      </div>
    </header>
  );
}
