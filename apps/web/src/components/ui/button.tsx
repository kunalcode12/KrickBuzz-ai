import type { ComponentProps } from 'react';
import { cn } from '@/lib/cn';
import { Loader } from './loader';

const VARIANTS = {
  solid: 'bg-text text-page hover:opacity-90',
  ink: 'bg-ink text-white hover:bg-ink/85',
  soft: 'bg-sunken text-text hover:brightness-95',
  butter: 'bg-butter text-ink hover:brightness-95',
  lilac: 'bg-lilac text-ink hover:brightness-95',
} as const;

const BASE =
  'inline-flex items-center justify-center gap-2 rounded-full font-medium transition-[opacity,scale,filter,background-color] active:scale-[0.97] disabled:pointer-events-none disabled:opacity-50';

export const buttonClass = (variant: keyof typeof VARIANTS = 'solid', className?: string) =>
  cn(BASE, 'min-h-11 px-5', VARIANTS[variant], className);

interface ButtonProps extends ComponentProps<'button'> {
  variant?: keyof typeof VARIANTS;
  busy?: boolean;
}

export function Button({ variant, busy, className, children, disabled, ...props }: ButtonProps) {
  return (
    <button
      type="button"
      className={cn(buttonClass(variant), 'relative', className)}
      disabled={disabled || busy}
      {...props}
    >
      <span className={cn('inline-flex items-center gap-2', busy && 'invisible')}>{children}</span>
      {busy && <Loader balls={3} label="Working on it" className="absolute text-lg" />}
    </button>
  );
}

interface IconButtonProps extends ComponentProps<'button'> {
  /** Says what the button does, since the icon alone cannot. */
  label: string;
  tone?: 'card' | 'sunken' | 'lilac' | 'ink' | 'plain';
  dot?: boolean;
}

const TONES = {
  card: 'bg-card',
  sunken: 'bg-sunken',
  lilac: 'bg-lilac text-ink',
  ink: 'bg-ink text-white',
  plain: 'bg-transparent',
} as const;

export function IconButton({
  label,
  tone = 'card',
  dot,
  className,
  children,
  ...props
}: IconButtonProps) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={cn(BASE, 'relative size-11 shrink-0', TONES[tone], className)}
      {...props}
    >
      {children}
      {dot && (
        <span className="absolute top-2.5 right-2.5 size-2.5 rounded-full border-2 border-card bg-coral" />
      )}
    </button>
  );
}
