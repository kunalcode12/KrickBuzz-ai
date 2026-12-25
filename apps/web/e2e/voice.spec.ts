import { expect, test, type Page } from '@playwright/test';
import { oversOnScreen, signIn } from './support/fan';

/** Collects what the page wants to say, because a test cannot hear it. */
const listenIn = (page: Page) =>
  page.addInitScript(() => {
    const spoken: string[] = [];
    Object.assign(window, { spoken });
    window.speechSynthesis.speak = (line) => void spoken.push(line.text);
  });

const spoken = (page: Page) =>
  page.evaluate(() => (window as unknown as { spoken: string[] }).spoken);

test('Listen reads the balls out loud until it is switched off', async ({ page }) => {
  await listenIn(page);
  await page.goto('/');
  const listen = page.getByRole('button', { name: 'Listen' });
  await listen.click();
  await expect(listen).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(async () => (await spoken(page)).length).toBeGreaterThan(3);
  expect((await spoken(page))[0]).toBe('Good evening. Every ball, just as it happens.');

  await listen.click();
  const { length } = await spoken(page);
  const before = await oversOnScreen(page);
  await expect.poll(() => oversOnScreen(page)).not.toBe(before);
  expect(await spoken(page)).toHaveLength(length);
});

test('a question that was spoken gets a spoken answer', async ({ page }) => {
  await signIn(page, 'Anaya');
  await listenIn(page);
  await page.addInitScript(() => {
    /** Understands the same sentence every time. */
    class Microphone extends EventTarget {
      onresult?: (event: object) => void;
      onend?: () => void;
      start() {
        const results = [[{ transcript: 'who is the top scorer' }]];
        setTimeout(() => this.onresult?.({ results }), 100);
        setTimeout(() => this.onend?.(), 200);
      }
      abort() {}
    }
    Object.assign(window, { SpeechRecognition: Microphone });
  });
  await page.goto('/ask');
  await page.getByRole('button', { name: 'Ask with your voice' }).click();

  const thread = page.getByRole('list', { name: 'Questions and answers' });
  await expect(thread.getByText('who is the top scorer')).toBeVisible();
  await expect(thread.getByText('Straight from the scorecard')).toBeVisible();
  const answer = await thread.locator('.sr-only').last().innerText();
  await expect.poll(() => spoken(page)).toEqual([answer]);
});
