import { expect, test } from '@playwright/test';
import { newEmail, signIn } from './support/fan';

test('a new fan picks, joins, and gets points when the over ends', async ({ page }) => {
  await page.goto('/');
  const card = page.getByRole('region', { name: 'Predict the next over' });
  const pick = card.getByRole('button', { name: /6–10/ });
  await pick.click();

  // Nobody is signed in yet, so the pick waits until there is an account.
  const form = page.getByRole('dialog');
  await form.getByLabel('Name').fill('Riya');
  await form.getByLabel('Email').fill(newEmail());
  const password = form.getByRole('textbox', { name: 'Password' });
  await password.fill('short');
  await form.getByRole('button', { name: 'Create account' }).click();
  await expect(form.getByText('Use at least 8 characters')).toBeVisible();
  await password.fill('a good password');
  await form.getByRole('button', { name: 'Create account' }).click();
  await expect(form).toBeHidden();

  // The over may have begun while the form was filled in. Then the next one is open.
  const saved = card.getByRole('button', { name: /You \+/ });
  await expect(async () => {
    if (!(await saved.isVisible())) await pick.click({ timeout: 2_000 });
    await expect(saved).toHaveAttribute('aria-pressed', 'true', { timeout: 2_000 });
    await expect(card.getByRole('button', { name: /11\+/ })).toBeDisabled({ timeout: 1_000 });
  }).toPass();

  // Two messages, if the pick from before the sign-up counted as well.
  const points = page.getByText(/Over \d+ went for \d+/).first();
  await expect(points).toBeVisible({ timeout: 20_000 });
});

test('the leaderboard shows the fan and the picks', async ({ page }) => {
  await signIn(page, 'Kabir');
  await page.goto('/fans');
  const card = page.getByRole('region', { name: 'Predict the next over' });
  await expect(async () => {
    const saved = card.getByRole('button', { name: /You \+/ });
    if (!(await saved.isVisible())) {
      await card.getByRole('button', { name: /0–5/ }).click({ timeout: 1_000 });
    }
    await expect(saved).toBeVisible({ timeout: 1_000 });
  }).toPass();
  await expect(page.getByText(/You said 0–5/).filter({ visible: true })).toBeVisible();
});
