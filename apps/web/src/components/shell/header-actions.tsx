'use client';

import { Bell, BellRing, Moon, Sun, UserRound } from 'lucide-react';
import { useState } from 'react';
import { Avatar, initials } from '@/components/ui/avatar';
import { IconButton } from '@/components/ui/button';
import { toggleAlerts, useAlerts } from '@/features/alerts/alerts';
import { useUser } from '@/features/auth/session';
import { cn } from '@/lib/cn';
import { AccountSheet } from './account-sheet';
import { setTheme, useIsDark } from './theme';

function ThemeButton() {
  const dark = useIsDark();
  return (
    <IconButton
      label={dark ? 'Use the light theme' : 'Use the dark theme'}
      className="hidden lg:inline-flex"
      onClick={(event) => setTheme(dark ? 'light' : 'dark', event.currentTarget)}
    >
      {dark ? <Sun className="size-5" /> : <Moon className="size-5" />}
    </IconButton>
  );
}

export function AlertsButton() {
  const status = useAlerts((s) => s.status);
  return (
    <IconButton
      label={status === 'on' ? 'Turn off wicket alerts' : 'Turn on wicket alerts'}
      dot={status === 'on'}
      disabled={status === 'busy'}
      className={cn(status === 'busy' && 'animate-live')}
      onClick={() => void toggleAlerts()}
    >
      {status === 'on' ? <BellRing className="size-5" /> : <Bell className="size-5" />}
    </IconButton>
  );
}

export function HeaderActions() {
  const user = useUser();
  const [open, setOpen] = useState(false);
  return (
    <div className="flex items-center gap-2">
      <ThemeButton />
      <AlertsButton />
      <button
        type="button"
        aria-label={user ? `${initials(user.name)}, your account` : 'Sign in and settings'}
        onClick={() => setOpen(true)}
        className="rounded-full transition-transform active:scale-95"
      >
        {user ? (
          <Avatar
            id={user.id}
            name={user.name}
            picture={user.picture}
            className="size-11 text-sm"
          />
        ) : (
          <span className="grid size-11 place-items-center rounded-full bg-mint text-ink">
            <UserRound className="size-5" />
          </span>
        )}
      </button>
      <AccountSheet open={open} onClose={() => setOpen(false)} />
    </div>
  );
}
