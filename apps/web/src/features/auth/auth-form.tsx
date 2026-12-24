'use client';

import { loginSchema, signupSchema, type AuthResponse } from '@krikbuzz/shared';
import { useMutation } from '@tanstack/react-query';
import { Eye, EyeOff } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Button, IconButton } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { toast } from '@/components/ui/toast';
import { api, ApiError, errorText } from '@/lib/api';
import { useSession } from './session';

export type AuthMode = 'signup' | 'login';

interface AuthFormProps {
  mode: AuthMode;
  onModeChange: (mode: AuthMode) => void;
  onDone: () => void;
}

type Errors = Record<string, string>;

/** The same rules the API uses, checked here first so mistakes show up without a round trip. */
function validate(mode: AuthMode, form: FormData): { body: object } | { errors: Errors } {
  const schema = mode === 'signup' ? signupSchema : loginSchema;
  const parsed = schema.safeParse(Object.fromEntries(form));
  if (parsed.success) return { body: parsed.data };
  const errors: Errors = {};
  for (const issue of parsed.error.issues) errors[String(issue.path[0])] ??= issue.message;
  return { errors };
}

export function AuthForm({ mode, onModeChange, onDone }: AuthFormProps) {
  const [errors, setErrors] = useState<Errors>({});
  const [showPassword, setShowPassword] = useState(false);
  const isSignup = mode === 'signup';

  const submit = useMutation({
    mutationFn: (body: object) => api<AuthResponse>(`/api/auth/${mode}`, { method: 'POST', body }),
    onSuccess: (auth) => {
      useSession.getState().signIn(auth);
      toast(
        isSignup ? `Welcome, ${auth.user.name}!` : `Good to see you, ${auth.user.name}!`,
        'good',
      );
      onDone();
    },
    onError: (error) => {
      const known = error instanceof ApiError ? error : null;
      if (known?.code === 'EMAIL_TAKEN') setErrors({ email: known.message });
      else setErrors(known?.fields ?? {});
    },
  });

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const result = validate(mode, new FormData(form));
    if ('errors' in result) {
      setErrors(result.errors);
      const first = Object.keys(result.errors)[0]!;
      (form.elements.namedItem(first) as HTMLInputElement | null)?.focus();
      return;
    }
    setErrors({});
    submit.mutate(result.body);
  };

  const switchMode = () => {
    setErrors({});
    submit.reset();
    onModeChange(isSignup ? 'login' : 'signup');
  };

  const problem = submit.error && Object.keys(errors).length === 0 ? errorText(submit.error) : null;

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-4">
      {isSignup && (
        <Field
          label="Name"
          name="name"
          autoComplete="nickname"
          placeholder="What other fans will see"
          error={errors.name}
        />
      )}
      <Field
        label="Email"
        name="email"
        type="email"
        inputMode="email"
        autoComplete="email"
        placeholder="you@example.com"
        error={errors.email}
      />
      <Field
        label="Password"
        name="password"
        type={showPassword ? 'text' : 'password'}
        autoComplete={isSignup ? 'new-password' : 'current-password'}
        placeholder={isSignup ? 'At least 8 characters' : ''}
        error={errors.password}
        trailing={
          <IconButton
            label={showPassword ? 'Hide password' : 'Show password'}
            tone="plain"
            className="size-10 text-muted"
            onClick={() => setShowPassword(!showPassword)}
          >
            {showPassword ? <EyeOff className="size-5" /> : <Eye className="size-5" />}
          </IconButton>
        }
      />
      {problem && (
        <p
          role="alert"
          className="animate-fade rounded-2xl bg-coral px-4 py-3 font-medium text-ink"
        >
          {problem}
        </p>
      )}
      <Button type="submit" busy={submit.isPending} className="min-h-12 text-base">
        {isSignup ? 'Create account' : 'Sign in'}
      </Button>
      <p className="text-center text-muted">
        {isSignup ? 'Already have an account?' : 'New here?'}{' '}
        <button
          type="button"
          onClick={switchMode}
          className="font-medium text-text underline underline-offset-4"
        >
          {isSignup ? 'Sign in' : 'Create an account'}
        </button>
      </p>
    </form>
  );
}
