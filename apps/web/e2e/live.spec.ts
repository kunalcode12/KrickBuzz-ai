import { currentInnings, formatOvers } from '@krikbuzz/shared';
import { expect, test } from '@playwright/test';
import { bowl, liveMatch, oversOnScreen, scoreboard } from './support/fan';

test('the score moves by itself, and every fan sees the same one', async ({ page, browser }) => {
  const other = await (await browser.newContext()).newPage();
  await Promise.all([page.goto('/'), other.goto('/')]);
  await expect(scoreboard(page)).toContainText('Live');

  const before = await oversOnScreen(page);
  await expect.poll(() => oversOnScreen(page)).not.toBe(before);
  await expect
    .poll(async () => {
      const [mine, theirs] = await Promise.all([oversOnScreen(page), oversOnScreen(other)]);
      return mine === theirs;
    })
    .toBe(true);
});

test('a wicket takes over the scoreboard', async ({ page, request }) => {
  await page.goto('/');
  await expect(scoreboard(page)).toContainText('Live');
  await Promise.all([
    bowl(request, 'wicket'),
    expect(scoreboard(page).locator('.stroke-coral')).toBeVisible(),
    // Screen readers can't see the animation, so they get a sentence instead.
    expect(page.getByRole('status').filter({ hasText: /^Wicket\. / })).toBeAttached(),
  ]);
});

test('a fan who loses the connection gets every missed ball back', async ({ page, request }) => {
  let inTunnel = false;
  const lines: { close: () => Promise<void> }[] = [];
  await page.routeWebSocket(/\/ws\?/, (socket) => {
    if (inTunnel) return void socket.close();
    socket.connectToServer();
    lines.push(socket);
  });
  let fullLoads = 0;
  page.on('request', (r) => {
    if (r.url().endsWith('/api/matches/demo')) fullLoads += 1;
  });

  await page.goto('/');
  await expect(scoreboard(page)).toContainText('Live');

  inTunnel = true;
  await lines.at(-1)!.close();
  await expect(scoreboard(page)).toContainText('Reconnecting');
  const missedFrom = (await liveMatch(request)).state.lastSeq;
  await expect
    .poll(async () => (await liveMatch(request)).state.lastSeq)
    .toBeGreaterThan(missedFrom + 3);

  inTunnel = false;
  await expect(scoreboard(page)).toContainText('Live');
  await expect
    .poll(async () => {
      const { state } = await liveMatch(request);
      return (await oversOnScreen(page)) === formatOvers(currentInnings(state).legalBalls);
    })
    .toBe(true);
  // Only ever loaded once. If a single ball were missing, the page would have had to start over.
  expect(fullLoads).toBe(1);
});
