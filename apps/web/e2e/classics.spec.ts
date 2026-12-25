import { expect, test, type Page } from '@playwright/test';
import { oversOnScreen, scoreboard } from './support/fan';

const controls = (page: Page) => page.getByRole('group', { name: 'Playback' });
const ending = (page: Page) => page.getByRole('region', { name: 'How it ended' });

test('a real match plays as it happened', async ({ page }) => {
  await page.goto('/matches');
  await page.getByRole('link', { name: /IPL 2019 final/ }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('IPL 2019 final');
  await expect(page.getByRole('heading', { name: 'Chennai Super Kings' })).toBeVisible();

  await page.getByRole('button', { name: 'As it happened' }).click();
  await expect(scoreboard(page)).toContainText('Replay');

  // The first wicket fell with the fifth ball of the fifth over, and it is bowled again here.
  await controls(page).getByRole('button', { name: 'Go to the next wicket' }).click();
  await expect.poll(() => oversOnScreen(page)).toBe('4.4');
  await expect(scoreboard(page)).toContainText('de Kock 29 (17)');
  expect(await oversOnScreen(page)).toBe('4.5');
  await controls(page).getByRole('button', { name: 'Pause' }).click();
  await expect(scoreboard(page)).toContainText('Paused');

  await controls(page).getByRole('slider', { name: 'Over' }).fill('40');
  await expect(ending(page)).toContainText('Mumbai Indians won by 1 run');
  await expect(ending(page)).toContainText('Shane Watson 80 (59)');
});

test('the same players can also play for a new ending', async ({ page }) => {
  await page.goto('/classics/wc-2007-final');
  await page.getByRole('button', { name: 'With a new ending' }).click();
  await expect(scoreboard(page)).toContainText('Replay');
  await controls(page).getByRole('slider', { name: 'Over' }).fill('40');
  await expect(ending(page)).toContainText('What really happened in 2007: India won by 5 runs');

  await ending(page).getByRole('button', { name: 'The real one' }).click();
  await expect(ending(page)).toBeHidden();
  await controls(page).getByRole('slider', { name: 'Over' }).fill('40');
  await expect(ending(page).getByRole('heading')).toHaveText('India won by 5 runs');
});

test('a match that is not on the list says so', async ({ page }) => {
  await page.goto('/classics/nothing-like-this');
  await expect(page.getByRole('heading', { name: 'No such match' })).toBeVisible();
  await page.getByRole('link', { name: 'See all matches' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Matches');
});
