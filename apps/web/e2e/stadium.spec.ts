import { expect, test, type Page } from '@playwright/test';
import { oversOnScreen, scoreboard } from './support/fan';

async function openStadium(page: Page): Promise<void> {
  await page.goto('/');
  await page.getByRole('tab', { name: 'Stadium' }).click();
  await expect(page.locator('canvas')).toBeVisible();
}

test('the stadium shows the same match, and is remembered for the next visit', async ({ page }) => {
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(error.message));
  await openStadium(page);
  await expect(scoreboard(page)).toContainText('Live');
  const before = await oversOnScreen(page);
  await expect.poll(() => oversOnScreen(page)).not.toBe(before);

  await page.reload();
  await expect(page.locator('canvas')).toBeVisible();
  await page.getByRole('tab', { name: 'Scoreboard' }).click();
  await expect(page.locator('canvas')).toHaveCount(0);
  await expect(scoreboard(page)).toContainText('Live');
  expect(problems).toEqual([]);
});

test('a fan can sit in the stands, hear the crowd and fill the screen', async ({ page }) => {
  await openStadium(page);
  const stands = page.getByRole('tab', { name: 'Stands' });
  await stands.click();
  await expect(stands).toHaveAttribute('aria-selected', 'true');

  const noise = page.getByRole('button', { name: 'Crowd noise' });
  await noise.click();
  await expect(noise).toHaveAttribute('aria-pressed', 'true');

  await page.getByRole('button', { name: 'Full screen' }).click();
  const leave = page.getByRole('button', { name: 'Leave full screen' });
  await expect(leave).toBeVisible();
  const { width, height } = page.viewportSize()!;
  await expect
    .poll(() => page.locator('canvas').boundingBox())
    .toEqual({ x: 0, y: 0, width, height });
  await expect(scoreboard(page)).toBeVisible();

  await leave.click();
  await expect(leave).toBeHidden();
  await expect(page.getByRole('navigation', { name: 'Main' })).toBeInViewport();
});

test('a browser without 3D graphics leads back to the scoreboard', async ({ page }) => {
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = () => null;
  });
  await page.goto('/');
  await page.getByRole('tab', { name: 'Stadium' }).click();
  await expect(page.getByRole('heading', { name: 'No stadium on this device' })).toBeVisible();
  await page.getByRole('button', { name: 'Back to the scoreboard' }).click();
  await expect(scoreboard(page)).toContainText('Live');
});
