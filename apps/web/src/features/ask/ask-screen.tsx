'use client';

import { ArrowDown, Plus, Sparkle } from 'lucide-react';
import { PageHeader } from '@/components/shell/page-header';
import { Buddy } from '@/components/ui/buddy';
import { Button, IconButton } from '@/components/ui/button';
import { Loader } from '@/components/ui/loader';
import { toast } from '@/components/ui/toast';
import { useUser } from '@/features/auth/session';
import { useMatch } from '@/features/live/store';
import { CompactScoreboard } from '@/features/scoreboard/scoreboard';
import { errorText } from '@/lib/api';
import { useStickToEnd } from '@/lib/hooks';
import { askWhenSignedIn, AskComposer } from './composer';
import { clearConversation, isBusy, useConversation } from './conversation';
import { suggestionsFor } from './suggestions';
import { Thread } from './thread';
import { useAskHistory } from './use-history';

function Welcome() {
  return (
    <div className="m-auto grid justify-items-center gap-2 py-6 text-center">
      <Buddy mood="happy" />
      <h2 className="text-3xl">What do you want to know?</h2>
      <p className="max-w-[38ch] text-balance text-muted">
        Answers come from every ball of this match and nothing else. If the match can&rsquo;t answer
        it, you&rsquo;ll be told so.
      </p>
    </div>
  );
}

function Suggestions({ onAsked }: { onAsked: () => void }) {
  const match = useMatch();
  const busy = useConversation(isBusy);
  if (!match) return <div className="h-11" />;
  return (
    <ul className="no-scrollbar -mx-3.5 flex gap-2 overflow-x-auto px-3.5 lg:mx-0 lg:flex-wrap lg:px-0">
      {suggestionsFor(match).map((question) => (
        <li key={question}>
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              askWhenSignedIn(question);
              onAsked();
            }}
            className="min-h-11 rounded-full bg-card px-4 font-medium whitespace-nowrap transition-[opacity,scale] active:scale-[0.97] disabled:opacity-50"
          >
            {question}
          </button>
        </li>
      ))}
    </ul>
  );
}

export function AskScreen() {
  useAskHistory();
  const user = useUser();
  const { turns, loaded } = useConversation();
  const { box, content, isAway, jumpToEnd } = useStickToEnd();

  const startOver = () => {
    clearConversation().catch((error: unknown) => toast(errorText(error), 'bad'));
  };

  return (
    <div className="mx-auto grid h-[calc(100dvh-env(safe-area-inset-bottom))] w-full max-w-3xl grid-rows-[auto_auto_1fr_auto] pb-3.5 lg:h-[calc(100dvh-6.25rem)]">
      <PageHeader
        title="Ask the match"
        icon={
          <span className="grid size-9 place-items-center rounded-full bg-text text-page">
            <Sparkle className="size-5" />
          </span>
        }
      >
        {turns.length > 0 && (
          <>
            <IconButton label="Start a new conversation" className="lg:hidden" onClick={startOver}>
              <Plus className="size-5" />
            </IconButton>
            <Button variant="soft" className="hidden bg-card lg:inline-flex" onClick={startOver}>
              <Plus className="size-4.5" /> New conversation
            </Button>
          </>
        )}
      </PageHeader>
      <CompactScoreboard className="mb-2" />

      <div className="relative min-h-0">
        <div
          ref={box}
          data-lenis-prevent
          className="thin-scroll h-full overflow-y-auto [overflow-anchor:none]"
        >
          <div ref={content} className="flex min-h-full flex-col justify-end py-3">
            {turns.length > 0 ? (
              <Thread turns={turns} />
            ) : loaded || !user ? (
              <Welcome />
            ) : (
              <Loader label="Loading your questions" className="m-auto text-muted" />
            )}
          </div>
        </div>
        {isAway && (
          <IconButton
            label="Go to the newest answer"
            tone="ink"
            onClick={jumpToEnd}
            className="absolute bottom-2 left-1/2 -translate-x-1/2 animate-pop shadow-lg"
          >
            <ArrowDown className="size-5" />
          </IconButton>
        )}
      </div>

      <div className="grid gap-2.5 pt-1">
        <Suggestions onAsked={jumpToEnd} />
        <AskComposer onAsked={jumpToEnd} />
      </div>
    </div>
  );
}
