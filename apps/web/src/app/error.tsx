'use client';

import { useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Notice } from '@/components/ui/notice';

export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <Notice
      mood="hurt"
      title="Something broke on this page"
      fullPage
      action={<Button onClick={retry}>Try again</Button>}
    >
      The match goes on. Try again, and if it keeps happening, reload the page.
    </Notice>
  );
}
