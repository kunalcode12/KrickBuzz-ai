import { createServer, type AddressInfo, type Socket } from 'node:net';

/*
 * Just enough of a Redis server to test pub/sub and the shared rate limit over a real connection,
 * so the tests need nothing installed. CI also runs them against a real Redis.
 */

type Reply = string | number | null | Reply[] | { status: string } | { error: string };

function encode(reply: Reply): string {
  if (reply === null) return '$-1\r\n';
  if (typeof reply === 'number') return `:${reply}\r\n`;
  if (typeof reply === 'string') return `$${Buffer.byteLength(reply)}\r\n${reply}\r\n`;
  if (Array.isArray(reply)) return `*${reply.length}\r\n${reply.map(encode).join('')}`;
  return 'status' in reply ? `+${reply.status}\r\n` : `-ERR ${reply.error}\r\n`;
}

/** Reads one command like "*2\r\n$4\r\nPING\r\n..." or returns null when it is incomplete. */
function readCommand(buffer: Buffer): { args: string[]; rest: Buffer } | null {
  let at = 0;
  const line = () => {
    const end = buffer.indexOf('\r\n', at);
    if (end === -1) return null;
    const text = buffer.toString('utf8', at, end);
    at = end + 2;
    return text;
  };
  const count = line();
  if (!count) return null;
  const args: string[] = [];
  for (let i = 0; i < Number(count.slice(1)); i++) {
    const size = line();
    if (!size) return null;
    const length = Number(size.slice(1));
    if (buffer.length < at + length + 2) return null;
    args.push(buffer.toString('utf8', at, at + length));
    at += length + 2;
  }
  return { args, rest: buffer.subarray(at) };
}

export async function startMiniRedis() {
  const sets = new Map<string, Map<string, number>>();
  const channels = new Map<string, Set<Socket>>();
  let published = 0;

  function run(socket: Socket, name: string, args: string[]): Reply {
    const key = args[0] ?? '';
    const set = sets.get(key) ?? new Map<string, number>();
    const sorted = () => [...set].sort((a, b) => a[1] - b[1]);
    switch (name) {
      case 'PING':
        return { status: 'PONG' };
      case 'INFO':
        return 'loading:0\r\nredis_version:7.2.0\r\n';
      case 'SUBSCRIBE':
        channels.set(key, (channels.get(key) ?? new Set()).add(socket));
        return ['subscribe', key, 1];
      case 'PUBLISH': {
        published++;
        const listeners = channels.get(key) ?? new Set();
        for (const listener of listeners) listener.write(encode(['message', key, args[1]!]));
        return listeners.size;
      }
      case 'ZADD':
        sets.set(key, set.set(args[2]!, Number(args[1])));
        return 1;
      case 'ZCARD':
        return set.size;
      case 'ZREM':
        return set.delete(args[1]!) ? 1 : 0;
      case 'ZREMRANGEBYSCORE':
        for (const [member, score] of set) if (score <= Number(args[2])) set.delete(member);
        return 0;
      case 'ZRANGE':
        return sorted()
          .slice(Number(args[1]), Number(args[2]) + 1)
          .flatMap(([member, score]) => [member, String(score)]);
      case 'PEXPIRE':
        return 1;
      default:
        return name === 'CLIENT' ? { status: 'OK' } : { error: `unknown command ${name}` };
    }
  }

  const sockets = new Set<Socket>();
  const dropConnections = () => sockets.forEach((socket) => socket.destroy());
  let isAway = false;
  const server = createServer((socket) => {
    if (isAway) {
      socket.destroy();
      return;
    }
    let buffer: Buffer = Buffer.alloc(0);
    let queued: [string, string[]][] | null = null;
    sockets.add(socket);
    socket.on('error', () => undefined);
    socket.on('close', () => {
      sockets.delete(socket);
      for (const listeners of channels.values()) listeners.delete(socket);
    });
    socket.on('data', (data) => {
      buffer = Buffer.concat([buffer, data]);
      for (let next = readCommand(buffer); next; next = readCommand(buffer)) {
        buffer = next.rest;
        const [command, ...args] = next.args as [string, ...string[]];
        const name = command.toUpperCase();
        if (name === 'MULTI') {
          queued = [];
          socket.write(encode({ status: 'OK' }));
        } else if (name === 'EXEC') {
          socket.write(encode(queued!.map(([n, a]) => run(socket, n, a))));
          queued = null;
        } else if (queued) {
          queued.push([name, args]);
          socket.write(encode({ status: 'QUEUED' }));
        } else {
          socket.write(encode(run(socket, name, args)));
        }
      }
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));

  return {
    url: `redis://127.0.0.1:${(server.address() as AddressInfo).port}`,
    publishCount: () => published,
    listenerCount: (channel: string) => channels.get(channel)?.size ?? 0,
    /** Drops everybody, like a short Redis outage. */
    dropConnections,
    /** Hangs up on everybody who calls, until it is no longer away. */
    setAway: (away: boolean) => {
      isAway = away;
      if (away) dropConnections();
    },
    close: () => {
      dropConnections();
      return new Promise<void>((resolve) => server.close(() => resolve()));
    },
  };
}
