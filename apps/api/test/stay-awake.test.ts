import { afterEach, expect, it, vi } from 'vitest';
import { loadConfig } from '../src/config';
import { createLogger } from '../src/lib/logger';
import { stayAwake } from '../src/lib/stay-awake';

const RENDER_WAITS_MS = 15 * 60_000;

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

it('calls its own address so often that Render does not put it to sleep', async () => {
  vi.useFakeTimers();
  // The first call gets lost, and that must not be the last one.
  const calls = vi
    .spyOn(globalThis, 'fetch')
    .mockRejectedValueOnce(new Error('No connection'))
    .mockResolvedValue(new Response());
  const { publicUrl } = loadConfig({ RENDER_EXTERNAL_URL: 'https://api.example.com' });
  stayAwake(publicUrl!, createLogger({ env: 'test', logLevel: 'silent' }));

  await vi.advanceTimersByTimeAsync(RENDER_WAITS_MS);
  expect(calls.mock.calls.length).toBeGreaterThanOrEqual(3);
  expect(calls.mock.calls.at(-1)![0]).toBe('https://api.example.com/api/health');
});

it('has no address of its own anywhere else', () => {
  expect(loadConfig({}).publicUrl).toBeUndefined();
});
