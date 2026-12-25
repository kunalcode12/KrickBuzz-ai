import { expect, test } from '@playwright/test';
import { ADMIN } from './support/addresses';
import { signIn } from './support/fan';

test('an admin signs in and bowls a six', async ({ page }) => {
  await page.goto('/login');
  const email = page.getByRole('textbox', { name: 'Email' });
  const password = page.getByRole('textbox', { name: 'Password' });
  await email.fill(ADMIN.email);
  await password.fill('not the password');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'password' })).toBeVisible();
  await password.fill(ADMIN.password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(email).toBeHidden();

  await page.goto('/admin');
  await expect(page.getByText('This server', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Six', exact: true }).click();
  await expect(page.getByText(/^Bowled 1\. .+, six\./)).toBeVisible();
});

test('a fan does not get to see the admin page', async ({ page }) => {
  await signIn(page, 'Curious Fan');
  await page.goto('/admin');
  await expect(page.getByText('Your account does not have the admin role.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Six', exact: true })).toHaveCount(0);
});
