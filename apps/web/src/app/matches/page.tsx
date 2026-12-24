import type { Metadata } from 'next';
import { Page } from '@/components/shell/page';
import { PageHeader } from '@/components/shell/page-header';
import { ClassicsList } from '@/features/classics/classics-list';
import { MatchesList } from '@/features/matches/matches-list';

export const metadata: Metadata = {
  title: 'Matches',
  description: 'Real matches to relive, the live match, what comes next and the latest results.',
};

export default function MatchesPage() {
  return (
    <Page>
      <PageHeader title="Matches" />
      <div className="grid gap-9">
        <ClassicsList />
        <MatchesList />
      </div>
    </Page>
  );
}
