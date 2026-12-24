'use client';

import dynamic from 'next/dynamic';
import { useState } from 'react';
import { Loader } from '@/components/ui/loader';
import { Sheet } from '@/components/ui/sheet';
import type { AuthMode } from './auth-form';
import { useAuthPrompt } from './prompt';

/* Loaded when it is first needed, so fans who only watch never download the form. */
const AuthForm = dynamic(() => import('./auth-form').then((m) => m.AuthForm), {
  loading: () => <Loader className="mx-auto my-16" />,
});

/** Opens on top of whatever the fan was doing, and carries on with it once they are signed in. */
export function AuthSheet() {
  const { reason, then, close } = useAuthPrompt();
  const [mode, setMode] = useState<AuthMode>('signup');

  return (
    <Sheet
      open={reason !== null}
      onClose={close}
      title={mode === 'signup' ? 'Join in' : 'Welcome back'}
    >
      <p className="-mt-2 text-muted">
        {mode === 'signup' ? 'Create a free account' : 'Sign in'} {reason}.
      </p>
      <AuthForm
        mode={mode}
        onModeChange={setMode}
        onDone={() => {
          close();
          then?.();
        }}
      />
    </Sheet>
  );
}
