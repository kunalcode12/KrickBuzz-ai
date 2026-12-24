'use client';

import { currentInnings } from '@krikbuzz/shared';
import { useState } from 'react';
import { Card, CardHead } from '@/components/ui/card';
import { PillTabs, Segmented } from '@/components/ui/tabs';
import { AskCard } from '@/features/ask/ask-card';
import { useUnread } from '@/features/chat/chat-data';
import { ChatPanel } from '@/features/chat/chat-panel';
import { CrowdCard } from '@/features/cheering/crowd-card';
import { ClassicNote } from '@/features/classics/classic-note';
import { ClassicsStrip } from '@/features/classics/classics-strip';
import { Booth } from '@/features/commentary/booth';
import { LiveCommentary } from '@/features/commentary/commentary';
import { TopPredictors } from '@/features/leaderboard/top-predictors';
import { useLive, useMatch } from '@/features/live/store';
import { MatchStrip } from '@/features/matches/match-strip';
import { PredictCard } from '@/features/predictions/predict-card';
import { AtTheCrease } from '@/features/scoreboard/at-the-crease';
import { OversList } from '@/features/scoreboard/overs-list';
import { RunRace } from '@/features/scoreboard/run-race';
import { RunsPerOver } from '@/features/scoreboard/runs-per-over';
import { cn } from '@/lib/cn';
import { useIsWide, useMediaQuery } from '@/lib/hooks';
import { CentreSkeleton } from './centre-skeleton';
import { LiveUnavailable } from './live-unavailable';
import { setPanel, usePanel, type Panel } from './panel';
import { Stage } from './stage';

/** A replay is watched alone. There is nobody to chat with, and nothing left to predict. */
const useIsLive = () => useLive((s) => s.kind === 'live');

const VIEWS = [
  { value: 'live', label: 'Live' },
  { value: 'overs', label: 'Overs' },
  { value: 'highlights', label: 'Highlights' },
] as const;

function OversView() {
  const match = useMatch()!;
  const current = currentInnings(match);
  return (
    <>
      <section
        data-team={current.batting.colour}
        className="h-60 rounded-card bg-team p-4.5 text-ink"
      >
        <RunsPerOver innings={current} className="h-full" />
      </section>
      <Card>
        <RunRace match={match} className="h-72" />
      </Card>
      {match.innings.toReversed().map((innings) => (
        <OversList key={innings.number} innings={innings} />
      ))}
    </>
  );
}

function PhoneCentre() {
  const [view, setView] = useState<(typeof VIEWS)[number]['value']>('live');
  const isLive = useIsLive();
  return (
    <div className="mx-auto grid w-full max-w-2xl gap-3.5 *:min-w-0">
      <Stage />
      {isLive && <ClassicNote className="px-1 text-sm" />}
      <Booth />
      <PillTabs label="Match views" options={VIEWS} value={view} onChange={setView} />
      {view === 'live' && (
        <>
          {isLive && <PredictCard />}
          <AtTheCrease />
          {isLive && <CrowdCard />}
          <Card>
            <CardHead title="Commentary" />
            <div className="mt-3">
              <LiveCommentary />
            </div>
          </Card>
          {isLive && <ClassicsStrip />}
          {isLive && <MatchStrip />}
        </>
      )}
      {view === 'overs' && <OversView />}
      {view === 'highlights' && (
        <Card>
          <LiveCommentary highlights />
        </Card>
      )}
    </div>
  );
}

/** Columns at the side stay in view while the page scrolls, right below the bar at the top. */
const RAIL = 'sticky top-20 h-[calc(100dvh-6rem)] min-h-0';

interface RailProps {
  /** The chat has a column of its own when there is room for a third one. */
  withChat: boolean;
}

/** The commentator, and under them everything that has been said so far. */
function CommentaryRail({ withChat }: RailProps) {
  const chosen = usePanel((s) => s.panel);
  const unread = useUnread((s) => s.count > 0);
  const panel = chosen === 'chat' && !withChat ? 'commentary' : chosen;
  return (
    <div className={cn('grid grid-rows-[auto_minmax(0,1fr)] gap-3.5', RAIL)}>
      <Booth />
      <Card className="grid min-h-0 grid-rows-[auto_minmax(0,1fr)] gap-4">
        <Segmented<Panel>
          label="Commentary and chat"
          value={panel}
          onChange={setPanel}
          options={[
            { value: 'commentary', label: 'Commentary' },
            { value: 'highlights', label: 'Highlights' },
            ...(withChat ? [{ value: 'chat' as const, label: 'Chat', dot: unread }] : []),
          ]}
        />
        {panel === 'chat' ? (
          <ChatPanel />
        ) : (
          <div
            key={panel}
            data-lenis-prevent
            className="thin-scroll -mr-2 min-h-0 overflow-y-auto pr-2"
          >
            <LiveCommentary highlights={panel === 'highlights'} />
          </div>
        )}
      </Card>
    </div>
  );
}

const ChatRail = () => (
  <Card className={cn('grid grid-rows-[auto_minmax(0,1fr)] gap-1', RAIL)}>
    <CardHead title="Fan chat" />
    <ChatPanel />
  </Card>
);

/** Everything below the stage. The cards take turns being the wide one. */
function WideCards() {
  const match = useMatch()!;
  if (!useIsLive()) {
    return (
      <div className="grid gap-3.5 *:min-w-0 xl:grid-cols-2">
        <AtTheCrease />
        <Card>
          <RunRace match={match} className="h-full min-h-72" />
        </Card>
      </div>
    );
  }
  return (
    <>
      <div className="grid gap-3.5 *:min-w-0 xl:grid-cols-12 xl:[&>*:nth-child(4n)]:col-span-7 xl:[&>*:nth-child(4n+1)]:col-span-5 xl:[&>*:nth-child(4n+2)]:col-span-7 xl:[&>*:nth-child(4n+3)]:col-span-5">
        <PredictCard slips={false} />
        <AtTheCrease />
        <CrowdCard />
        <Card>
          <RunRace match={match} className="h-full min-h-72" />
        </Card>
        <TopPredictors className="min-h-72" />
        <AskCard className="min-h-72" />
      </div>
      <ClassicsStrip />
    </>
  );
}

function WideCentre() {
  const isLive = useIsLive();
  const hasThird = useMediaQuery('(min-width: 106rem)') && isLive;
  return (
    <div
      className={cn(
        'grid items-start gap-3.5',
        hasThird
          ? 'grid-cols-[23.5rem_minmax(0,1fr)_23.5rem]'
          : 'grid-cols-[minmax(0,1fr)_21.5rem] xl:grid-cols-[minmax(0,1fr)_24rem]',
      )}
    >
      {hasThird && <CommentaryRail withChat={false} />}
      <div className="grid min-w-0 gap-3.5">
        <Stage wide />
        <WideCards />
      </div>
      {hasThird ? <ChatRail /> : <CommentaryRail withChat={isLive} />}
    </div>
  );
}

export function MatchCentre() {
  const wide = useIsWide();
  const phase = useLive((s) => s.phase);
  if (phase === 'loading') return <CentreSkeleton />;
  if (phase === 'failed') return <LiveUnavailable />;
  return wide ? <WideCentre /> : <PhoneCentre />;
}
