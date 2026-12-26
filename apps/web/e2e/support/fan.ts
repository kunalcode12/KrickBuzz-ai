import type { AuthResponse, ForcedOutcome, MatchSnapshot } from '@krikbuzz/shared';
import { expect, test as base, type APIRequestContext, type Page } from '@playwright/test';
import { ADMIN, API_URL } from './addresses';

let fans = 0;

/**
 * Tests that need a second fan ask for `other`, a browser window of its own. It has to be closed again:
 * the match goes on in there, and a few forgotten windows slow down every test after this one.
 */
export const test = base.extend<{ other: Page }>({
  other: async ({ browser }, provide) => {
    const context = await browser.newContext();
    await provide(await context.newPage());
    await context.close();
  },
});

/** An address nobody else in this run uses, not even a test in another worker. */
export const newEmail = () => `fan-${process.pid}-${Date.now()}-${(fans += 1)}@e2e.dev`;

/** Creates an account through the API and opens every page signed in, without using the form. */
export async function signIn(page: Page, name: string): Promise<void> {
  const response = await page.request.post(`${API_URL}/api/auth/signup`, {
    data: { name, email: newEmail(), password: 'a good password' },
  });
  expect(response.status()).toBe(201);
  const { token, user } = (await response.json()) as AuthResponse;
  await page.addInitScript(
    (session) => localStorage.setItem('krikbuzz.session', session),
    JSON.stringify({ state: { token, user }, version: 0 }),
  );
}

export async function liveMatch(request: APIRequestContext): Promise<MatchSnapshot> {
  const response = await request.get(`${API_URL}/api/matches/demo`);
  return (await response.json()) as MatchSnapshot;
}

/** Has the admin order the next ball. */
export async function bowl(request: APIRequestContext, outcome: ForcedOutcome): Promise<void> {
  const login = await request.post(`${API_URL}/api/auth/login`, { data: ADMIN });
  const { token } = (await login.json()) as AuthResponse;
  const response = await request.post(`${API_URL}/api/matches/demo/simulate`, {
    data: { balls: 1, outcome },
    headers: { Authorization: `Bearer ${token}` },
  });
  expect(response.status()).toBe(200);
}

export const scoreboard = (page: Page) => page.getByRole('region', { name: 'Live score' });

/** The overs on the scoreboard, for example "14.3". */
export async function oversOnScreen(page: Page): Promise<string | undefined> {
  const text = await scoreboard(page).innerText();
  return text.match(/\b\d+\.\d\b(?!\d)/)?.[0];
}
