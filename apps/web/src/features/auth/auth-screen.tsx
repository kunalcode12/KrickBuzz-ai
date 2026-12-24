'use client';

import type { Route } from 'next';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { Buddy } from '@/components/ui/buddy';
import { Card } from '@/components/ui/card';
import { LogoMark } from '@/components/ui/logo';
import { AuthForm, type AuthMode } from './auth-form';
import { useUser } from './session';

const COPY = {
  signup: {
    title: 'Join the crowd',
    text: 'Predict overs, chat with other fans and ask the match anything.',
  },
  login: { title: 'Welcome back', text: 'Your points and predictions are waiting.' },
};

/** Sign-in as a page of its own, for direct links. Inside the app it opens as a sheet instead. */
export function AuthScreen({ mode }: { mode: AuthMode }) {
  const router = useRouter();
  const user = useUser();
  const { title, text } = COPY[mode];
  useEffect(() => {
    if (user) router.replace('/');
  }, [user, router]);

  return (
    <div className="mx-auto grid min-h-[calc(100dvh-env(safe-area-inset-top))] w-full max-w-md content-center gap-4 py-8 lg:min-h-[calc(100dvh-7rem)]">
      <Link href="/" className="display flex items-center gap-2.5 text-[1.35rem] lg:hidden">
        <LogoMark className="size-8" />
        Krikbuzz
      </Link>
      <div className="grid">
        <div className="-mb-6 flex items-end justify-between gap-2 rounded-t-card bg-butter px-5 pt-5 pb-11 text-ink">
          <div>
            <h1 className="text-3xl">{title}</h1>
            <p className="mt-1.5 font-medium">{text}</p>
          </div>
          <Buddy mood="happy" className="-mr-1 h-24 shrink-0" />
        </div>
        <Card className="p-5">
          <AuthForm
            mode={mode}
            onModeChange={(next) => router.replace(`/${next}` as Route)}
            onDone={() => router.replace('/')}
          />
        </Card>
      </div>
    </div>
  );
}
