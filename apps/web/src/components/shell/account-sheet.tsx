'use client';

import { ChevronRight, Download, LogOut, ShieldCheck } from 'lucide-react';
import Link from 'next/link';
import { Avatar } from '@/components/ui/avatar';
import { Button, buttonClass } from '@/components/ui/button';
import { Segmented } from '@/components/ui/tabs';
import { Sheet } from '@/components/ui/sheet';
import { Switch } from '@/components/ui/switch';
import { toast } from '@/components/ui/toast';
import { toggleAlerts, useAlerts } from '@/features/alerts/alerts';
import { useAuthPrompt } from '@/features/auth/prompt';
import { useSession } from '@/features/auth/session';
import { install, useInstallOffer } from '@/features/install/install';
import { characterOf } from '@/features/commentators/characters';
import { useCommentator } from '@/features/commentators/choice';
import { Portrait } from '@/features/commentators/portrait';
import { chooseVoice } from '@/features/commentators/voice-sheet';
import { setTheme, useTheme } from './theme';

const THEMES = [
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
  { value: 'system', label: 'Auto' },
] as const;

export function AccountSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { user, signOut } = useSession();
  const theme = useTheme();
  const alerts = useAlerts((s) => s.status);
  const { voice, on: speaking } = useCommentator();
  const canInstall = useInstallOffer((s) => s.offer !== null);

  return (
    <Sheet open={open} onClose={onClose} title={user ? 'Your account' : 'Settings'}>
      {user ? (
        <Link
          href="/profile"
          onClick={onClose}
          className="flex items-center gap-3.5 rounded-3xl bg-sunken p-4 transition-[filter] hover:brightness-95"
        >
          <Avatar
            id={user.id}
            name={user.name}
            picture={user.picture}
            className="size-14 text-base"
          />
          <span className="min-w-0 flex-1">
            <span className="block truncate font-semibold">{user.name}</span>
            <span className="block truncate text-sm text-muted">Your profile and picture</span>
          </span>
          <ChevronRight className="size-5 shrink-0 text-muted" aria-hidden />
        </Link>
      ) : (
        <Button
          variant="butter"
          className="min-h-12"
          onClick={() => {
            onClose();
            useAuthPrompt.setState({ reason: 'to predict, chat and ask questions', then: null });
          }}
        >
          Sign in or create an account
        </Button>
      )}

      <Segmented label="Theme" options={THEMES} value={theme} onChange={(next) => setTheme(next)} />
      <Switch
        label="Wicket alerts"
        hint="A notification for every wicket"
        checked={alerts === 'on'}
        disabled={alerts === 'busy'}
        onChange={() => void toggleAlerts()}
      />
      <button
        type="button"
        onClick={() => {
          onClose();
          chooseVoice();
        }}
        className="flex items-center gap-3.5 text-left"
      >
        <Portrait voice={voice} mood="happy" className="size-12" />
        <span className="min-w-0 flex-1">
          <span className="block font-medium">Commentator</span>
          <span className="block truncate text-sm text-muted">
            {characterOf(voice).name}
            {speaking && ', read out loud'}
          </span>
        </span>
        <ChevronRight className="size-5 shrink-0 text-muted" aria-hidden />
      </button>

      {canInstall && (
        <Button variant="soft" className="min-h-12" onClick={() => void install()}>
          <Download className="size-4.5" /> Install the app
        </Button>
      )}
      {user && (
        <div className="flex flex-wrap gap-2 pt-1">
          {user.role === 'admin' && (
            <Link href="/admin" onClick={onClose} className={buttonClass('soft')}>
              <ShieldCheck className="size-4.5" /> Admin
            </Link>
          )}
          <Button
            variant="soft"
            onClick={() => {
              signOut();
              onClose();
              toast('You are signed out.');
            }}
          >
            <LogOut className="size-4.5" /> Sign out
          </Button>
        </div>
      )}
    </Sheet>
  );
}
