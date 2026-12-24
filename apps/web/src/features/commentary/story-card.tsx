import type { InningsSummary } from '@krikbuzz/shared';
import { Sparkle } from 'lucide-react';
import { cn } from '@/lib/cn';

interface StoryCardProps {
  summary: InningsSummary;
  /** Whose innings it was. */
  city: string;
  className?: string;
}

/** The innings in a few lines and three highlights, written by the AI from the scorecard. */
export function StoryCard({ summary, city, className }: StoryCardProps) {
  return (
    <article className={cn('grid gap-3 rounded-3xl bg-lilac p-4.5 text-ink', className)}>
      <p className="flex items-center gap-2 text-sm font-medium">
        <Sparkle className="size-4" aria-hidden />
        {city}&rsquo;s innings in short
      </p>
      <h3 className="text-xl">{summary.headline}</h3>
      <p>{summary.body}</p>
      <ol className="grid gap-2">
        {summary.highlights.map((highlight, i) => (
          <li key={highlight} className="flex gap-3 rounded-2xl bg-white/55 px-3.5 py-2.5">
            <span aria-hidden className="display text-lg leading-snug">
              {i + 1}
            </span>
            {highlight}
          </li>
        ))}
      </ol>
    </article>
  );
}
