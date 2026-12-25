import type { LiveMessage } from '@krikbuzz/shared';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { LiveConnection, type ConnectionStatus } from '@/features/live/connection';

/** Stands in for the browser's WebSocket, so a test can play the network. */
class FakeSocket {
  static all: FakeSocket[] = [];
  static get last() {
    return FakeSocket.all.at(-1)!;
  }

  onmessage: ((event: { data: string }) => void) | null = null;
  onclose: (() => void) | null = null;
  closed = false;

  constructor(readonly url: string) {
    FakeSocket.all.push(this);
  }
  close() {
    this.closed = true;
  }
  say(message: Partial<LiveMessage>) {
    this.onmessage?.({ data: JSON.stringify(message) });
  }
}

let lastSeq = 0;
let statuses: ConnectionStatus[] = [];
let heard: string[] = [];
let connection: LiveConnection;

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('WebSocket', FakeSocket);
  FakeSocket.all = [];
  lastSeq = 0;
  statuses = [];
  heard = [];
  connection = new LiveConnection({
    url: () => `ws://api/ws?since=${lastSeq}`,
    onStatus: (status) => statuses.push(status),
    onMessage: (message) => heard.push(message.type),
  });
});
afterEach(() => {
  connection.stop();
  vi.useRealTimers();
});

const goLive = () => {
  connection.start();
  FakeSocket.last.say({ type: 'hello' });
};

it('is live once the server says hello', () => {
  goLive();
  expect(statuses).toEqual(['connecting', 'live']);
  expect(heard).toEqual(['hello']);
});

it('comes back after the line drops, and asks for the balls since the last one it has', () => {
  goLive();
  lastSeq = 41;
  FakeSocket.last.onclose!();
  expect(statuses.at(-1)).toBe('reconnecting');
  expect(FakeSocket.all).toHaveLength(1);

  vi.advanceTimersByTime(600);
  expect(FakeSocket.all).toHaveLength(2);
  expect(FakeSocket.last.url).toBe('ws://api/ws?since=41');
  FakeSocket.last.say({ type: 'hello' });
  expect(statuses.at(-1)).toBe('live');
});

it('notices a dead line that never reported an error', () => {
  goLive();
  // Half a minute of normal play. As long as balls keep coming, nothing may cut the line.
  for (let i = 0; i < 12; i++) {
    vi.advanceTimersByTime(2_500);
    FakeSocket.last.say({ type: 'ball' });
  }
  expect(statuses).toEqual(['connecting', 'live']);

  const silent = FakeSocket.last;
  vi.advanceTimersByTime(8_000);
  expect(statuses.at(-1)).toBe('reconnecting');
  expect(silent.closed).toBe(true);
});

it('waits longer after every failure, but never more than ten seconds', () => {
  vi.spyOn(Math, 'random').mockReturnValue(1);
  connection.start();
  const waits = Array.from({ length: 7 }, () => {
    const before = FakeSocket.all.length;
    FakeSocket.last.onclose!();
    let waited = 0;
    while (FakeSocket.all.length === before) {
      vi.advanceTimersByTime(100);
      waited += 100;
    }
    return waited;
  });
  expect(waits).toEqual([600, 1200, 2400, 4800, 9600, 10_000, 10_000]);
});

it('spreads fans out, so they do not all return in the same instant', () => {
  const waitWith = (random: number) => {
    vi.spyOn(Math, 'random').mockReturnValue(random);
    connection.start();
    const before = FakeSocket.all.length;
    FakeSocket.last.onclose!();
    let waited = 0;
    while (FakeSocket.all.length === before) {
      vi.advanceTimersByTime(10);
      waited += 10;
    }
    return waited;
  };
  expect(waitWith(0)).toBe(300);
  expect(waitWith(1)).toBe(600);
});

it('skips the wait when the phone is back online, and leaves a healthy line alone', () => {
  goLive();
  connection.wake();
  expect(FakeSocket.all).toHaveLength(1);

  FakeSocket.last.onclose!();
  connection.wake();
  expect(FakeSocket.all).toHaveLength(2);
});

it('stays away once it has been stopped', () => {
  goLive();
  connection.stop();
  connection.wake();
  vi.advanceTimersByTime(60_000);
  expect(FakeSocket.all).toHaveLength(1);
  expect(FakeSocket.last.closed).toBe(true);
});
