import type { Metadata } from 'next';
import { Page } from '@/components/shell/page';
import { BackLink } from '@/components/shell/page-header';
import { ClassicScreen } from '@/features/classics/classic-screen';

export const metadata: Metadata = {
  title: 'Relive a real match',
  description: 'Every ball of a real match, as it happened or with a new ending.',
};

/** Renders a match's page on its first visit, and serves that as a static page from then on. */
export const generateStaticParams = () => [];

export default async function ClassicPage({ params }: PageProps<'/classics/[id]'>) {
  const { id } = await params;
  return (
    <Page>
      <BackLink href="/matches">All matches</BackLink>
      <ClassicScreen id={id} />
    </Page>
  );
}
