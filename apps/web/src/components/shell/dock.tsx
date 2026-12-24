'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useUnread } from '@/features/chat/chat-data';
import { cn } from '@/lib/cn';
import { DOCK, hidesDock, isActive } from './navigation';

export function Dock() {
  const pathname = usePathname();
  const unread = useUnread((s) => s.count > 0);
  if (hidesDock(pathname)) return null;
  const active = DOCK.findIndex((item) => isActive(item.href, pathname));

  return (
    <>
      <div
        aria-hidden
        className="pointer-events-none fixed inset-x-0 bottom-0 z-20 h-28 bg-linear-to-t from-page from-35% to-transparent lg:hidden"
      />
      <nav
        aria-label="Main"
        className="fixed bottom-[max(1rem,env(safe-area-inset-bottom))] left-1/2 z-30 flex -translate-x-1/2 rounded-full bg-dock p-1.5 text-dock-text shadow-lg shadow-black/15 lg:hidden"
      >
        {active >= 0 && (
          <span
            aria-hidden
            className="absolute top-1.5 left-1.5 h-12 w-14 rounded-full bg-ice transition-[translate] duration-450 ease-soft"
            style={{ translate: `${active * 100}% 0` }}
          />
        )}
        {DOCK.map(({ href, label, icon: Icon }, i) => (
          <Link
            key={href}
            href={href}
            aria-label={label}
            aria-current={i === active ? 'page' : undefined}
            className={cn(
              'relative grid h-12 w-14 place-items-center rounded-full transition-colors duration-300 focus-visible:outline-white',
              i === active ? 'text-ink' : 'hover:text-white',
            )}
          >
            <Icon className="size-5.5" strokeWidth={1.9} />
            {href === '/chat' && unread && (
              <span className="absolute top-2.5 right-3 size-2.5 rounded-full border-2 border-dock bg-coral">
                <span className="sr-only">New messages</span>
              </span>
            )}
          </Link>
        ))}
      </nav>
    </>
  );
}
