import { expect, test, type Page } from '@playwright/test';
import { bowl, signIn } from './support/fan';

const box = (page: Page) => page.getByRole('textbox', { name: 'Your message' });
const messageWith = (page: Page, words: string) =>
  page.getByRole('listitem').filter({ hasText: words });

async function say(page: Page, words: string): Promise<void> {
  await box(page).fill(words);
  await box(page).press('Enter');
  await expect(box(page)).toHaveValue('');
}

test('messages reach other fans at once, and abuse does not', async ({ page, browser }) => {
  const other = await (await browser.newContext()).newPage();
  await signIn(page, 'Meera');
  await Promise.all([page.goto('/chat'), other.goto('/chat')]);

  const hello = `Hello there ${Date.now()}`;
  await say(page, hello);
  await expect(other.getByText(hello)).toBeVisible();

  await box(page).fill('that umpire is a bastard');
  await box(page).press('Enter');
  await expect(page.getByText(/wasn't sent/)).toBeVisible();
  // It stays in the box, so it can be changed instead of typed again.
  await expect(box(page)).toHaveValue('that umpire is a bastard');
  await expect(other.getByText('bastard')).toHaveCount(0);
});

test('five messages in ten seconds is the limit', async ({ page }) => {
  await signIn(page, 'Dev');
  await page.goto('/chat');
  for (let i = 1; i <= 5; i++) await say(page, `Message ${i} of five`);
  await box(page).fill('One too many');
  await box(page).press('Enter');
  await expect(
    page
      .getByText(/\d+ ?s/)
      .filter({ visible: true })
      .first(),
  ).toBeVisible();
  await expect(box(page)).toHaveValue('One too many');
});

test('fans answer each other and react to what was said', async ({ page, browser }) => {
  const other = await (await browser.newContext()).newPage();
  await Promise.all([signIn(page, 'Nikhil'), signIn(other, 'Farah')]);
  await Promise.all([page.goto('/chat'), other.goto('/chat')]);
  const claim = `Best final ever ${Date.now()}`;
  await say(other, claim);

  // On a phone a tap on a message shows everything that can be done with it.
  const options = page.getByRole('dialog', { name: 'Farah' });
  await messageWith(page, claim).getByText(claim).tap();
  await options.getByRole('button', { name: '🔥' }).click();
  await expect(messageWith(other, claim).getByRole('button', { name: /🔥\s*1/ })).toBeVisible();

  await messageWith(page, claim).getByText(claim).tap();
  await options.getByRole('button', { name: 'Reply' }).click();
  await say(page, 'Not even close');
  await expect(messageWith(other, 'Not even close')).toContainText(claim);
});

test('the third umpire checks what a fan claims', async ({ page }) => {
  await signIn(page, 'Tara');
  await page.goto('/chat');
  await say(page, '@ai Kohli has scored 20000 runs in the IPL');
  // Without the key of an AI there is no verdict, but the numbers are there for everyone to see.
  const answer = messageWith(page, 'The books say');
  await expect(answer).toContainText('Umpire’s call');
  await expect(answer).toContainText('Virat Kohli');
  await expect(answer).toContainText('In answer to Tara');
});

/** Answers in place of KLIPY, so no test ever asks the real one. */
async function pretendGifs(page: Page): Promise<string[]> {
  const searches: string[] = [];
  const gif = (id: string, about: string) => ({
    id,
    content_description: about,
    media_formats: { tinygif: { url: `https://static.klipy.com/${id}.gif`, dims: [220, 160] } },
  });
  await page.context().route('https://api.klipy.com/**', (route) => {
    const words = new URL(route.request().url()).searchParams.get('q') ?? '';
    searches.push(words);
    return route.fulfill({
      headers: { 'Access-Control-Allow-Origin': '*' },
      json: { results: [gif('a', `First for ${words}`), gif('b', `Second for ${words}`)] },
    });
  });
  await page.context().route('https://static.klipy.com/**', (route) =>
    route.fulfill({
      contentType: 'image/gif',
      body: Buffer.from('R0lGODlhAQABAIAAAP9vWwAAACwAAAAAAQABAAACAkQBADs=', 'base64'),
    }),
  );
  return searches;
}

test('a GIF is found, sent and seen by others', async ({ page, browser }) => {
  const other = await (await browser.newContext()).newPage();
  await signIn(page, 'Ishaan');
  await signIn(other, 'Diya');
  const [searches] = await Promise.all([pretendGifs(page), pretendGifs(other)]);
  await Promise.all([page.goto('/chat'), other.goto('/chat')]);

  await page.getByRole('button', { name: 'Add a GIF, a sticker or a ball' }).click();
  await expect(page.getByRole('img', { name: 'First for cricket', exact: true })).toBeVisible();
  await page.getByRole('searchbox', { name: 'Search for a GIF on KLIPY' }).fill('dance');
  await page.getByRole('button', { name: 'Second for cricket dance' }).click();
  expect(searches).toEqual(['cricket', 'cricket dance']);

  const gif = other.getByRole('listitem').getByRole('img', { name: 'Second for cricket dance' });
  await expect(gif).toBeVisible();
  expect(await gif.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  await other.context().close();
});

test('stickers and balls go along with a message', async ({ page, request }) => {
  await signIn(page, 'Vivaan');
  await pretendGifs(page);
  await page.goto('/chat');
  await page.getByRole('button', { name: 'Add a GIF, a sticker or a ball' }).click();
  await page.getByRole('tab', { name: 'Stickers' }).click();
  await page.getByRole('button', { name: 'Howzat' }).click();
  await expect(page.getByRole('img', { name: 'Howzat' }).last()).toBeVisible();

  // Straight from the commentary to the chat.
  await page.goto('/');
  await bowl(request, 'six');
  await page
    .getByRole('button', { name: /^Talk about it in the chat: Six/ })
    .first()
    .click();
  await expect(page.getByRole('button', { name: 'Remove the ball' })).toBeVisible();
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
  const words = `What a hit ${Date.now()}`;
  await say(page, words);
  await expect(messageWith(page, words)).toContainText(/Ball \d+\.\d/);
});
