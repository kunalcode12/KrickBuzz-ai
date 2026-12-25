import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { signIn } from './support/fan';

const PAGES = [
  '/',
  '/scorecard',
  '/ask',
  '/chat',
  '/fans',
  '/matches',
  '/classics/ipl-2019-final',
  '/profile',
  '/credits',
  '/login',
  '/nowhere',
];

for (const path of PAGES) {
  test(`${path} works, fits the screen and is accessible`, async ({ page }) => {
    const problems: string[] = [];
    page.on('pageerror', (error) => problems.push(error.message));
    page.on('console', (message) => {
      const expected = path === '/nowhere' && message.text().includes('404');
      if (message.type() === 'error' && !expected) problems.push(message.text());
    });
    // Contrast can only be measured when nothing is fading in or out.
    await page.emulateMedia({ reducedMotion: 'reduce' });
    if (path !== '/login') await signIn(page, 'Zoya Khan');

    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
    await expect(page.locator('.skeleton')).toHaveCount(0);

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);

    // Which teams play is random. Violet is the darkest colour, so what is readable there is
    // readable on all of them.
    await page.locator('[data-team]').evaluateAll((areas) => {
      for (const area of areas) (area as HTMLElement).dataset.team = 'violet';
    });
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(violations.map((v) => `${v.id}: ${v.nodes[0]?.html}`)).toEqual([]);
    expect(problems).toEqual([]);
  });
}

test('every page can be reached from the navigation', async ({ page, isMobile }) => {
  await page.goto('/');
  const main = page.getByRole('navigation', { name: 'Main' }).filter({ visible: true });
  const stops = isMobile
    ? ['Scorecard', 'Ask', 'Chat', 'Leaderboard']
    : ['Scorecard', 'Ask the match', 'Leaderboard', 'Matches'];
  for (const name of stops) {
    await page.goto('/');
    await main.getByRole('link', { name, exact: false }).click();
    await expect(page.getByRole('heading', { level: 1 })).not.toHaveText('Live match');
  }
});
