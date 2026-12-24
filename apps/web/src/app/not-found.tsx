import Link from 'next/link';
import { Page } from '@/components/shell/page';
import { buttonClass } from '@/components/ui/button';
import { Notice } from '@/components/ui/notice';

export default function NotFound() {
  return (
    <Page>
      <Notice
        mood="lost"
        title="That one went out of the ground"
        fullPage
        action={
          <Link href="/" className={buttonClass()}>
            Back to the match
          </Link>
        }
      >
        There is no page at this address.
      </Notice>
    </Page>
  );
}
