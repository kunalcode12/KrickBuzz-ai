import { expect, test } from '@playwright/test';
import { signIn } from './support/fan';

test('a photo is cut to size, and everybody sees it in the chat', async ({ page, browser }) => {
  await signIn(page, 'Asha');
  await page.goto('/profile');
  // Any picture will do, so this one is of the page itself.
  const photo = await page.screenshot();
  await page
    .locator('input[type=file]')
    .setInputFiles({ name: 'me.png', mimeType: 'image/png', buffer: photo });
  const sheet = page.getByRole('dialog', { name: 'Move it into place' });
  await sheet.getByRole('slider', { name: 'Size of the photo' }).fill('2');
  await sheet.getByRole('button', { name: 'Use this photo' }).click();
  await expect(page.getByText('Looking good!')).toBeVisible();
  await expect(sheet).toBeHidden();

  const other = await (await browser.newContext()).newPage();
  await Promise.all([page.goto('/chat'), other.goto('/chat')]);
  const words = `New photo ${Date.now()}`;
  await page.getByRole('textbox', { name: 'Your message' }).fill(words);
  await page.keyboard.press('Enter');
  const message = other.getByRole('listitem').filter({ hasText: words });
  const picture = message.locator('img[src*="/api/photos/"]');
  await expect(picture).toBeVisible();
  await expect
    .poll(() => picture.evaluate((image) => (image as HTMLImageElement).naturalWidth))
    .toBe(256);
});

test('a file that is no picture is refused politely', async ({ page }) => {
  await signIn(page, 'Rohan');
  await page.goto('/profile');
  await page
    .locator('input[type=file]')
    .setInputFiles({ name: 'me.png', mimeType: 'image/png', buffer: Buffer.from('not a picture') });
  await expect(page.getByText(/not a picture your browser can open/)).toBeVisible();
});

test('a drawn picture and a new name are saved for good', async ({ page }) => {
  await signIn(page, 'Ishaan');
  await page.goto('/profile');
  await page.getByRole('radio', { name: 'tiger' }).click();
  await expect(page.getByRole('radio', { name: 'tiger' })).toBeChecked();

  await page.getByRole('button', { name: 'Change your name' }).click();
  await page.getByRole('textbox', { name: 'Your name' }).fill('Ishaan the Tiger');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: 'Ishaan the Tiger' })).toBeVisible();
});

test('the commentator can be changed, and the match is told in their words', async ({ page }) => {
  await page.goto('/');
  const booth = page.getByRole('region', { name: 'Commentator' });
  await booth.getByRole('button', { name: /Change the commentator/ }).click();
  const sheet = page.getByRole('dialog', { name: 'Who tells the match?' });
  await sheet.getByRole('radio', { name: /Dadi/ }).click();
  await expect(sheet.getByRole('radio', { name: /Dadi/ })).toBeChecked();
  await page.keyboard.press('Escape');
  await expect(booth).toContainText('Dadi');
  await page.reload();
  await expect(booth).toContainText('Dadi');
});
