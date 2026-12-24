import { Page } from '@/components/shell/page';
import { MatchCentre } from '@/features/match-centre/match-centre';

export default function HomePage() {
  return (
    <Page>
      <h1 className="sr-only">Live match</h1>
      <MatchCentre />
    </Page>
  );
}
