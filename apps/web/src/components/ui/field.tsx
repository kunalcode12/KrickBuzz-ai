import { useId, type ComponentProps, type ReactNode } from 'react';
import { cn } from '@/lib/cn';

interface FieldProps extends ComponentProps<'input'> {
  label: string;
  error?: string;
  /** Something small inside the right edge, such as a "show password" button. */
  trailing?: ReactNode;
}

export function Field({ label, error, trailing, className, ...props }: FieldProps) {
  const id = useId();
  return (
    <div className="grid gap-1.5">
      <label htmlFor={id} className="font-medium">
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          className={cn(
            'h-12 w-full rounded-2xl border-2 border-transparent bg-sunken px-4 text-base outline-none transition-colors placeholder:text-muted focus:border-text',
            error && 'border-alert',
            trailing && 'pr-14',
            className,
          )}
          {...props}
        />
        {trailing && (
          <div className="absolute inset-y-0 right-1.5 grid place-items-center">{trailing}</div>
        )}
      </div>
      {error && (
        <p id={`${id}-error`} className="animate-fade text-sm font-medium text-alert">
          {error}
        </p>
      )}
    </div>
  );
}
