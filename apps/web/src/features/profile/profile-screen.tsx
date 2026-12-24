'use client';

import { AVATARS, NAME_MAX_LENGTH, PHOTO_TYPES, type PublicUser } from '@krikbuzz/shared';
import { Camera, Check, LogOut, Pencil, Trash2 } from 'lucide-react';
import { useRef, useState } from 'react';
import { Avatar, pictureUrl } from '@/components/ui/avatar';
import { Button, IconButton } from '@/components/ui/button';
import { Card, CardHead } from '@/components/ui/card';
import { Notice } from '@/components/ui/notice';
import { toast } from '@/components/ui/toast';
import { useAuthPrompt } from '@/features/auth/prompt';
import { useSession, useUser } from '@/features/auth/session';
import { characterOf } from '@/features/commentators/characters';
import { useVoice } from '@/features/commentators/choice';
import { Portrait } from '@/features/commentators/portrait';
import { chooseVoice } from '@/features/commentators/voice-sheet';
import { MyPoints } from '@/features/leaderboard/my-points';
import { MyPredictions } from '@/features/predictions/my-predictions';
import { cn } from '@/lib/cn';
import { PhotoSheet } from './photo-sheet';
import { useChangeProfile } from './profile';

function Name({ user }: { user: PublicUser }) {
  const { mutate, isPending } = useChangeProfile();
  const [draft, setDraft] = useState<string | null>(null);

  if (draft === null) {
    return (
      <div className="flex min-w-0 items-center justify-center gap-1">
        <h2 className="min-w-0 truncate text-3xl">{user.name}</h2>
        <IconButton label="Change your name" tone="plain" onClick={() => setDraft(user.name)}>
          <Pencil className="size-4.5" />
        </IconButton>
      </div>
    );
  }
  const name = draft.trim();
  return (
    <form
      className="flex w-full items-center gap-2 rounded-full bg-white/60 p-1.5 pl-5"
      onSubmit={(event) => {
        event.preventDefault();
        if (name === user.name) setDraft(null);
        else mutate({ name }, { onSuccess: () => setDraft(null) });
      }}
    >
      <input
        autoFocus
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        onKeyDown={(event) => event.key === 'Escape' && setDraft(null)}
        maxLength={NAME_MAX_LENGTH}
        autoComplete="nickname"
        aria-label="Your name"
        className="min-w-0 flex-1 bg-transparent text-lg font-medium outline-none"
      />
      <IconButton
        type="submit"
        tone="ink"
        label="Save your name"
        disabled={isPending || !name}
        className={cn(isPending && 'animate-live')}
      >
        <Check className="size-5" />
      </IconButton>
    </form>
  );
}

function Pictures({ user }: { user: PublicUser }) {
  const { mutate, isPending, variables } = useChangeProfile();
  return (
    <Card>
      <CardHead title="Or pick a drawn one">
        {user.picture && (
          <Button
            variant="soft"
            className="min-h-9 px-3.5 text-sm"
            disabled={isPending}
            onClick={() => mutate({ avatar: null })}
          >
            <Trash2 className="size-4" /> No picture
          </Button>
        )}
      </CardHead>
      <div
        role="radiogroup"
        aria-label="Picture"
        className="mt-3 grid grid-cols-4 gap-3 sm:grid-cols-6"
      >
        {AVATARS.map((name) => {
          const picture = `avatar:${name}`;
          const chosen = user.picture === picture;
          const saving =
            isPending && variables && 'avatar' in variables && variables.avatar === name;
          return (
            <button
              key={name}
              type="button"
              role="radio"
              aria-checked={chosen}
              aria-label={name}
              disabled={isPending}
              onClick={() => mutate({ avatar: name })}
              className={cn(
                'relative aspect-square rounded-full transition-[scale,box-shadow] duration-300 ease-spring hover:scale-105 active:scale-95',
                chosen && 'shadow-[0_0_0_3px_var(--card),0_0_0_6px_var(--text)]',
                saving && 'animate-live',
              )}
            >
              <img
                src={pictureUrl(picture)}
                alt=""
                width={96}
                height={96}
                draggable={false}
                className="size-full rounded-full"
              />
            </button>
          );
        })}
      </div>
    </Card>
  );
}

function FavouriteVoice() {
  const { name, about, card } = characterOf(useVoice());
  const voice = useVoice();
  return (
    <section
      className={cn(
        'flex items-end gap-3 overflow-hidden rounded-card pr-4.5 pl-2 text-ink transition-colors duration-500',
        card,
      )}
    >
      <Portrait voice={voice} mood="happy" className="-mb-1 size-28 shrink-0 rounded-none" />
      <div className="grid flex-1 justify-items-start gap-2.5 py-4">
        <div>
          <h2 className="text-xl">{name}</h2>
          <p className="leading-snug">{about}</p>
        </div>
        <Button
          variant="ink"
          onClick={chooseVoice}
          className="min-h-10 px-4 text-sm"
          aria-label="Change your commentator"
        >
          Change
        </Button>
      </div>
    </section>
  );
}

function Profile({ user }: { user: PublicUser }) {
  const { mutate, isPending } = useChangeProfile();
  const picker = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);

  return (
    <div className="mx-auto grid max-w-2xl items-start gap-3.5 *:min-w-0 lg:max-w-none lg:grid-cols-[24rem_1fr]">
      <div className="grid gap-3.5">
        <section className="relative grid justify-items-center gap-3.5 overflow-hidden rounded-[2rem] bg-butter p-5 pt-7 text-ink">
          <span
            aria-hidden
            className="absolute inset-x-0 top-0 h-32 bg-ink/6 [clip-path:ellipse(75%_100%_at_50%_0)]"
          />
          <div className="relative">
            <Avatar
              id={user.id}
              name={user.name}
              picture={user.picture}
              className="size-36 text-5xl shadow-[0_0_0_6px_#fff]"
            />
            <IconButton
              label="Upload a photo"
              tone="ink"
              onClick={() => picker.current?.click()}
              className="absolute right-0 bottom-0 size-12"
            >
              <Camera className="size-5.5" />
            </IconButton>
            <input
              ref={picker}
              type="file"
              accept={PHOTO_TYPES.join()}
              className="sr-only"
              tabIndex={-1}
              aria-hidden
              onChange={(event) => {
                setFile(event.target.files?.[0] ?? null);
                // So that the same photo can be picked again.
                event.target.value = '';
              }}
            />
          </div>
          <div className="relative grid w-full justify-items-center text-center">
            <Name user={user} />
            <p className="max-w-full truncate">{user.email}</p>
          </div>
        </section>
        <MyPoints />
        <FavouriteVoice />
      </div>
      <div className="grid gap-3.5">
        <Pictures user={user} />
        <MyPredictions />
        <Button
          variant="soft"
          className="justify-self-start bg-card"
          onClick={() => {
            useSession.getState().signOut();
            toast('You are signed out.');
          }}
        >
          <LogOut className="size-4.5" /> Sign out
        </Button>
      </div>
      <PhotoSheet
        file={file}
        busy={isPending}
        onClose={() => setFile(null)}
        onDone={(photo) =>
          mutate(
            { photo },
            {
              onSuccess: () => {
                setFile(null);
                toast('Looking good!', 'good');
              },
            },
          )
        }
      />
    </div>
  );
}

export function ProfileScreen() {
  const user = useUser();
  if (user) return <Profile user={user} />;
  return (
    <Notice
      mood="happy"
      title="This is where your profile goes"
      action={
        <Button
          onClick={() => useAuthPrompt.setState({ reason: 'to see your profile', then: null })}
        >
          Sign in
        </Button>
      }
    >
      Add a photo, collect points and pick the commentator you like best.
    </Notice>
  );
}
