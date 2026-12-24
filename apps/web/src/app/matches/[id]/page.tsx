import type { Metadata } from 'next';
import { Page } from '@/components/shell/page';
import { PageHeader } from '@/components/shell/page-header';
import { FinishedMatch } from '@/features/matches/finished-match';

export const metadata: Metadata = { title: 'Result' };

/** Renders a match's page on its first visit, and serves that as a static page from then on. */
export const generateStaticParams = () => [];

export default async function MatchPage({ params }: PageProps<'/matches/[id]'>) {
  const { id } = await params;
  return (
    <Page>
      <PageHeader title="Result" back="/matches" />
      <FinishedMatch id={id} />
    </Page>
  );
}
