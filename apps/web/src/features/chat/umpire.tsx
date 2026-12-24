import { cn } from '@/lib/cn';

/** The AI in the chat: an umpire with an earpiece who has seen every replay. */
export function Umpire({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 96 96"
      className={cn('size-9 shrink-0 rounded-full bg-lilac stroke-ink', className)}
      fill="none"
      strokeWidth="2.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M14 97q3-19 21-22l13 7 13-7q18 3 21 22z" fill="#fff" />
      <path d="M41 66h14v11q-7 7-14 0z" fill="#a8683f" />
      <path d="m48 84-4 4 4 9 4-9z" className="fill-ink" />
      <path d="M30 40h36q2 34-18 34T30 40z" fill="#a8683f" />
      <path d="M31 39q0-21 17-21t17 21q-17-6-34 0z" fill="#fff" />
      <path d="M21 42q27-11 54 0-3 7-11 4.5-16-4.5-32 0Q24 49 21 42z" fill="#fff" />
      <circle cx="40" cy="53" r="2.6" className="fill-ink" stroke="none" />
      <circle cx="56" cy="53" r="2.6" className="fill-ink" stroke="none" />
      <path d="M48 53q-2.5 4.5 0 5.5M42 65q6 2 12 0" />
      <path d="M66 52q5 0 5 5t-5 5" className="fill-coral" />
      <path d="M68 62q-1 8-10 9" strokeWidth="2" />
    </svg>
  );
}
