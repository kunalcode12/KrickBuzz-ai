/** A cricket ball seen from the front. The app icons are drawn from the same shape. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 28 28" className={className} aria-hidden>
      <circle cx="14" cy="14" r="14" className="fill-coral" />
      <g fill="none" className="stroke-ink" strokeLinecap="round">
        <path d="M9 2.2C13 6 13 22 9 25.8M19 2.2C15 6 15 22 19 25.8" strokeWidth="1.7" />
        <path
          d="m10.2 8.5-2.4.8M11.3 14H8.6m1.6 5.5-2.4-.8m10-10.2 2.4.8M16.7 14h2.7m-1.6 5.5 2.4-.8"
          strokeWidth="1.5"
        />
      </g>
    </svg>
  );
}
