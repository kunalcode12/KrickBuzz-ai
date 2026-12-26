/**
 * Checks a running API the way a crowd would: many fans connect at once, every ball has to reach
 * all of them within a second, and fans who drop out have to get back every ball they missed.
 *
 *   npm run live-check                                       50 fans against http://localhost:4000
 *   npm run live-check -- https://your-api.onrender.com
 *   npm run live-check -- https://your-api.onrender.com --fans 100 --seconds 40
 */
import { parseArgs } from 'node:util';

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    fans: { type: 'string', default: '50' },
    seconds: { type: 'string', default: '30' },
    match: { type: 'string', default: 'demo' },
  },
});
const api = (positionals[0] ?? 'http://localhost:4000').replace(/\/$/, '');
const fans = Number(values.fans);
const seconds = Number(values.seconds);
const { match } = values;

const LIMIT_MS = 1000;
const DROPOUTS = Math.min(5, fans);

let failures = 0;
function report(ok, name, detail = '') {
  if (!ok) failures++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
}

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Opens a WebSocket and notes when each ball arrives. */
function connect(since) {
  const url = new URL('/ws', api.replace(/^http/, 'ws'));
  url.searchParams.set('matchId', match);
  if (since !== undefined) url.searchParams.set('since', String(since));
  const socket = new WebSocket(url);
  const balls = [];
  socket.addEventListener('message', ({ data }) => {
    const message = JSON.parse(data);
    if (message.type === 'ball') balls.push({ seq: message.seq, at: performance.now() });
  });
  return new Promise((resolve, reject) => {
    const fail = () => reject(new Error(`Could not connect to ${url}`));
    socket.addEventListener('open', () => resolve({ socket, balls }), { once: true });
    socket.addEventListener('error', fail, { once: true });
  });
}

/** Waits up to 90 seconds, because a free server that fell asleep needs a minute to wake up. */
async function isHealthy() {
  try {
    const response = await fetch(`${api}/api/health`, { signal: AbortSignal.timeout(90_000) });
    return (await response.json()).status === 'ok';
  } catch {
    return false;
  }
}

const isUnbroken = (balls) => balls.every((b, i) => i === 0 || b.seq === balls[i - 1].seq + 1);
const percentile = (sorted, p) =>
  sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))];

console.log(`Checking ${api} with ${fans} fans for ${seconds} seconds\n`);

const wakeUp = performance.now();
if (!(await isHealthy())) {
  console.log('The API does not answer there. Is the address right, and is the server running?');
  process.exit(1);
}
report(true, 'health check', `${Math.round(performance.now() - wakeUp)} ms`);

const connecting = performance.now();
const crowd = await Promise.all(Array.from({ length: fans }, () => connect()));
report(true, `${fans} fans connected`, `${Math.round(performance.now() - connecting)} ms`);

// Some fans lose their network in the middle and come back with the last ball they saw.
await pause(seconds * 400);
const dropouts = crowd.slice(0, DROPOUTS).map((fan) => {
  fan.socket.close();
  return { before: fan.balls, lastSeq: fan.balls.at(-1)?.seq };
});
await pause(8_000);
const returned = await Promise.all(
  dropouts.map(async ({ before, lastSeq }) => {
    const reconnectedAt = performance.now();
    return { before, lastSeq, reconnectedAt, fan: await connect(lastSeq) };
  }),
);
await pause(Math.max(5_000, seconds * 600 - 8_000));

const watching = crowd.slice(DROPOUTS);
const everyone = [...crowd, ...returned.map((r) => r.fan)];
everyone.forEach(({ socket }) => socket.close());

const arrivals = new Map();
for (const { balls } of watching) {
  for (const { seq, at } of balls) arrivals.set(seq, [...(arrivals.get(seq) ?? []), at]);
}
// The last ball may still have been on its way when we stopped listening.
const seqs = [...arrivals.keys()].sort((a, b) => a - b).slice(0, -1);
const complete = seqs.filter((seq) => arrivals.get(seq).length === watching.length);
report(
  seqs.length > 0 && complete.length === seqs.length,
  'every ball reached every fan',
  `${complete.length} of ${seqs.length} balls`,
);

const spreads = seqs
  .flatMap((seq) => {
    const times = arrivals.get(seq);
    const first = Math.min(...times);
    return times.map((at) => at - first);
  })
  .sort((a, b) => a - b);
const worst = spreads.at(-1) ?? Infinity;
report(
  worst < LIMIT_MS,
  'all fans see a ball within a second of each other',
  `typical ${percentile(spreads, 0.5)?.toFixed(1)} ms, 99% ${percentile(spreads, 0.99)?.toFixed(1)} ms, worst ${worst.toFixed(1)} ms`,
);

report(
  watching.every(({ balls }) => isUnbroken(balls)),
  'balls arrive in order, none skipped and none repeated',
);

const firstTimes = seqs.map((seq) => Math.min(...arrivals.get(seq)));
const gaps = firstTimes.slice(1).map((at, i) => at - firstTimes[i]);
const longest = Math.max(...gaps);
report(
  longest <= 3_000,
  'at least one ball every 3 seconds',
  `longest gap ${Math.round(longest)} ms`,
);

report(
  returned.every(({ lastSeq, fan }) => fan.balls[0]?.seq === lastSeq + 1 && isUnbroken(fan.balls)),
  `${DROPOUTS} fans dropped out and got back every ball they missed`,
  returned.map(({ lastSeq, fan }) => `after ${lastSeq}: ${fan.balls.length}`)[0],
);

const since = seqs[0] - 1;
const rest = await fetch(`${api}/api/matches/${match}/balls?since=${since}`);
const { balls: stored } = await rest.json();
const storedSeqs = new Set(stored.map((b) => b.seq));
report(
  seqs.every((seq) => storedSeqs.has(seq)) && isUnbroken(stored) && stored[0].seq === since + 1,
  'the REST feed has the same balls',
  `${stored.length} after ${since}`,
);

console.log(failures === 0 ? '\nAll good.' : `\n${failures} check(s) failed.`);
process.exit(failures === 0 ? 0 : 1);
