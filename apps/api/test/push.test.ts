import webpush, { WebPushError } from 'web-push';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { startServer, waitFor, type TestServer } from './support/server';

const keys = webpush.generateVAPIDKeys();
const browser = (id: string) => ({
  endpoint: `https://fcm.googleapis.com/fcm/send/${id}`,
  keys: { p256dh: 'a-public-key', auth: 'a-secret' },
});

let server: TestServer;
const send = vi.spyOn(webpush, 'sendNotification');
beforeAll(async () => {
  server = await startServer({
    env: { VAPID_PUBLIC_KEY: keys.publicKey, VAPID_PRIVATE_KEY: keys.privateKey },
  });
});
beforeEach(() => {
  send.mockReset().mockResolvedValue({ statusCode: 201, body: '', headers: {} });
});
afterAll(() => server.close());

describe('wicket alerts', () => {
  it('go to every subscribed browser when a wicket falls, and only then', async () => {
    expect((await server.get('/api/push/key')).body).toEqual({ publicKey: keys.publicKey });
    for (const id of ['one', 'two', 'two']) {
      expect((await server.post('/api/push/subscribe', browser(id))).status).toBe(204);
    }
    await server.bowl(3, 'four');
    expect(send).not.toHaveBeenCalled();

    const [ball] = await server.bowl(1, 'wicket');
    await waitFor(() => send.mock.calls.length === 2);
    const message = JSON.parse(send.mock.calls[0]![1] as string);
    expect(message.title).toContain(ball!.wicket!.player.split(' ').at(-1));
    expect(message).toMatchObject({ tag: 'demo-wicket', url: '/' });
  });

  it('stop for a browser that unsubscribed or threw its subscription away', async () => {
    send.mockImplementation(async ({ endpoint }) => {
      if (endpoint.endsWith('two')) throw new WebPushError('gone', 410, {}, '', endpoint);
      return { statusCode: 201, body: '', headers: {} };
    });
    await server.bowl(1, 'wicket');
    await waitFor(() => send.mock.calls.length === 2);
    await server.post('/api/push/unsubscribe', { endpoint: browser('one').endpoint });

    send.mockClear();
    await server.bowl(1, 'wicket');
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(send).not.toHaveBeenCalled();
  });

  it('only accept addresses of real push services', async () => {
    for (const endpoint of [
      'https://evil.example/fcm.googleapis.com',
      'http://fcm.googleapis.com/send/1',
      'https://localhost/admin',
      'https://notfcm.googleapis.com.evil.example/x',
    ]) {
      const { status } = await server.post('/api/push/subscribe', { ...browser('x'), endpoint });
      expect(status).toBe(400);
    }
  });
});
