import { expect, it } from 'vitest';
import { startServer, waitFor, watch } from './support/server';

// A busy machine can hold up one run. Real drift would be there in every run, so trying again
// tells the two apart.
it('bowls on time and does not drift', { retry: 3 }, async () => {
  const server = await startServer({ bowling: true, env: { BALL_INTERVAL_MS: '50' } });
  const fan = await watch(server.address);
  await waitFor(() => fan.seqs.length >= 5);
  const from = { at: performance.now(), count: fan.seqs.length };
  await waitFor(() => fan.seqs.length >= from.count + 60, 10_000);
  const perBall = (performance.now() - from.at) / (fan.seqs.length - from.count);
  expect(perBall).toBeGreaterThan(45);
  expect(perBall).toBeLessThan(56);
  fan.close();
  await server.close();
});
