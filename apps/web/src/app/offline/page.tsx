import type { Metadata } from 'next';
import Link from 'next/link';
import { Page } from '@/components/shell/page';
import { buttonClass } from '@/components/ui/button';
import { Notice } from '@/components/ui/notice';

export const metadata: Metadata = { title: 'Offline', robots: { index: false } };

/** Shown by the service worker when a page was never opened before and there is no connection. */
export default function OfflinePage() {
  return (
    <Page>
      <Notice
        mood="lost"
        title="You're offline"
        fullPage
        action={
          <Link href="/scorecard" className={buttonClass()}>
            Open the saved scorecard
          </Link>
        }
      >
        This page needs a connection. The last scorecard you saw is still here.
      </Notice>
    </Page>
  );
}
