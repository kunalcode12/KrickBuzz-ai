import { cn } from '@/lib/cn';

interface SwitchProps {
  label: string;
  hint: string;
  checked: boolean;
  disabled?: boolean;
  onChange: () => void;
}

export function Switch({ label, hint, checked, disabled, onChange }: SwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={onChange}
      className="flex items-center justify-between gap-4 rounded-2xl py-1.5 text-left disabled:opacity-60"
    >
      <span>
        <span className="block font-medium">{label}</span>
        <span className="block text-sm text-muted">{hint}</span>
      </span>
      <span
        aria-hidden
        className={cn(
          'relative h-8 w-14 shrink-0 rounded-full transition-colors duration-300',
          checked ? 'bg-ice' : 'bg-sunken',
        )}
      >
        <span
          className={cn(
            'absolute top-1 left-1 size-6 rounded-full transition-[translate,background-color] duration-300 ease-soft',
            checked ? 'translate-x-6 bg-ink' : 'bg-muted',
          )}
        />
      </span>
    </button>
  );
}
