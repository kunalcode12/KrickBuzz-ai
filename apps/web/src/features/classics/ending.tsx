'use client';

import type { ClassicStory } from '@krikbuzz/shared';
import { Dices, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Crest } from '@/components/ui/crest';
import { useMatch } from '@/features/live/store';
import { yearOf } from './classics';

interface EndingProps {
  story: ClassicStory;
  onReplay: () => void;
  onFresh: () => void;
}

/** After the last ball: how it ended, and how it really ended when this was a fresh one. */
export function Ending({ story, onReplay, onFresh }: EndingProps) {
  const match = useMatch();
  const classic = match?.fixture.classic;
  if (!match?.result || !classic) return null;
  const winner = match.fixture.teams.find((team) => team.code === match.result?.winner);
  const wasFresh = classic.mode === 'again';

  return (
    <section
      aria-label="How it ended"
      data-team={winner?.colour}
      className="grid animate-rise gap-4 rounded-[2rem] bg-team p-5 text-ink lg:grid-cols-[auto_1fr_auto] lg:items-center lg:p-6"
    >
      {winner && <Crest team={winner} className="size-20" />}
      <div>
        <h2 className="text-3xl">{match.result.text}</h2>
        <p className="mt-1.5 font-medium">
          {wasFresh
            ? `What really happened in ${yearOf(classic.date)}: ${story.result}.`
            : `The stars: ${story.heroes.join(', ')}.`}
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button variant="ink" onClick={onFresh}>
          <Dices className="size-5" /> {wasFresh ? 'Another ending' : 'A new ending'}
        </Button>
        <Button variant="soft" className="bg-white/55 text-ink" onClick={onReplay}>
          <RotateCcw className="size-4.5" /> {wasFresh ? 'The real one' : 'Watch it again'}
        </Button>
      </div>
    </section>
  );
}
