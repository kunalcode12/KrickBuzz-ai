import { expect, test } from '@playwright/test';
import { liveMatch, signIn } from './support/fan';

test('answers come from the scorecard, and are still there after a reload', async ({ page }) => {
  await signIn(page, 'Tara');
  await page.goto('/ask');
  await page.getByRole('button', { name: 'Who is the top scorer?' }).click();

  const thread = page.getByRole('list', { name: 'Questions and answers' });
  await expect(thread.getByText('Straight from the scorecard')).toBeVisible();
  const { state } = await liveMatch(page.request);
  const batters = state.innings.flatMap((innings) => innings.batters.map((b) => b.name));
  const answer = await thread.locator('.sr-only').last().innerText();
  expect(batters.some((name) => answer.includes(name))).toBe(true);

  await page.reload();
  await expect(thread.getByText('Who is the top scorer?')).toBeVisible();
  await expect(thread).toContainText(answer);
});

test('a question the match can not answer is refused, not guessed', async ({ page }) => {
  await signIn(page, 'Ishaan');
  await page.goto('/ask');
  const box = page.getByRole('textbox', { name: 'Your question' });
  await box.fill('What is the captain’s favourite food?');
  await box.press('Enter');
  await expect(page.getByText(/not in this match’s data/).first()).toBeAttached();
});
