import { expect, test } from '@playwright/test';
import { scoreboard } from './support/fan';

test('the scorecard opens without a connection', async ({ page, context }) => {
  await page.goto('/');
  await expect(scoreboard(page)).toContainText('Live');
  await page.evaluate(async () => {
    const { active } = await navigator.serviceWorker.ready;
    if (active?.state === 'activated') return;
    await new Promise((resolve) => active?.addEventListener('statechange', resolve));
  });
  // The page saves the match at the end of every over.
  await expect
    .poll(() => page.evaluate(async () => (await (await caches.open('matches')).keys()).length))
    .toBeGreaterThan(0);

  await context.setOffline(true);
  await page.goto('/scorecard');
  await expect(page.getByRole('heading', { name: 'Batting' }).first()).toBeVisible();
  await expect(page.getByText(/Saved copy from/)).toBeVisible();

  await page.goto('/matches/demo-999');
  await expect(page.getByRole('heading', { name: "You're offline" })).toBeVisible();

  await context.setOffline(false);
  await page.goto('/scorecard');
  await expect(page.getByText(/Saved copy from/)).toBeHidden();
});
