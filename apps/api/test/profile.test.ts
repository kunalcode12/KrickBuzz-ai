import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { startServer, type TestServer } from './support/server';

/** The smallest things that count as pictures: the right first bytes and a little more. */
const PNG = Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), Buffer.alloc(40, 1)]);
const JPEG = Buffer.concat([Buffer.from('ffd8ffe0', 'hex'), Buffer.alloc(40, 2)]);
const file = (bytes: Buffer, type: string) => new Blob([new Uint8Array(bytes)], { type });

describe('a profile', () => {
  let server: TestServer;
  beforeEach(async () => {
    server = await startServer();
  });
  afterEach(() => server.close());

  it('has no picture until a fan chooses one', async () => {
    const { user } = await server.signUp('Meera');
    expect(Object.keys(user).sort()).toEqual(['email', 'id', 'name', 'role']);
  });

  it('changes the name, and the new login carries it into the chat', async () => {
    const { token } = await server.signUp('Meera');
    const changed = await server.put('/api/profile', { name: '  Meera K ', avatar: 'lion' }, token);
    expect(changed.status).toBe(200);
    expect(changed.body.user).toMatchObject({ name: 'Meera K', picture: 'avatar:lion' });

    const { body } = await server.post(
      '/api/matches/demo/chat',
      { text: 'Hello' },
      changed.body.token,
    );
    expect(body.message).toMatchObject({ name: 'Meera K', picture: 'avatar:lion' });
  });

  it('shows older messages with the new name and picture', async () => {
    const { token } = await server.signUp('Meera');
    await server.post('/api/matches/demo/chat', { text: 'Hello' }, token);
    await server.put('/api/profile', { name: 'Mia', avatar: 'cobra' }, token);
    const { body } = await server.get('/api/matches/demo/chat');
    expect(body.messages[0]).toMatchObject({ name: 'Mia', picture: 'avatar:cobra' });
  });

  it('keeps a photo and serves it to everybody, cached for ever', async () => {
    const { token, user } = await server.signUp();
    const sent = await server.put('/api/profile/photo', file(PNG, 'image/png'), token);
    expect(sent.status).toBe(200);
    const { picture } = sent.body.user;
    expect(picture).toMatch(new RegExp(`^/api/photos/${user.id}/[0-9a-f]{12}$`));

    const photo = await fetch(`http://${server.address}${picture}`);
    expect(photo.status).toBe(200);
    expect(photo.headers.get('content-type')).toBe('image/png');
    expect(photo.headers.get('cache-control')).toContain('immutable');
    expect(photo.headers.get('x-content-type-options')).toBe('nosniff');
    expect(photo.headers.get('content-security-policy')).toContain("default-src 'none'");
    expect(Buffer.from(await photo.arrayBuffer())).toEqual(PNG);

    // Another photo gets another address, so nobody is left looking at the old one.
    const next = await server.put('/api/profile/photo', file(JPEG, 'image/jpeg'), token);
    expect(next.body.user.picture).not.toBe(picture);
    // Choosing a drawn picture, or none, throws the photo away.
    const none = await server.put('/api/profile', { avatar: null }, token);
    expect(none.body.user.picture).toBeUndefined();
    const gone = await fetch(`http://${server.address}${next.body.user.picture}`);
    expect(gone.status).toBe(404);
  });

  it('believes the bytes, not the label', async () => {
    const { token } = await server.signUp();
    const html = Buffer.from('<script>alert(1)</script>');
    for (const body of [file(html, 'image/png'), file(html, 'text/html'), { photo: 'x' }]) {
      const { status } = await server.put('/api/profile/photo', body, token);
      expect(status).toBe(415);
    }
  });

  it('refuses what is too large, too rude, unknown or not logged in', async () => {
    const { token } = await server.signUp();
    const large = file(Buffer.concat([PNG, Buffer.alloc(100_000)]), 'image/png');
    expect((await server.put('/api/profile/photo', large, token)).status).toBe(413);
    expect((await server.put('/api/profile', { name: 'You idiot' }, token)).status).toBe(400);
    expect((await server.put('/api/profile', { name: '  ' }, token)).status).toBe(400);
    expect((await server.put('/api/profile', { avatar: 'dragon' }, token)).status).toBe(400);
    expect((await server.put('/api/profile', { name: 'Mia' })).status).toBe(401);
    expect((await server.put('/api/profile/photo', file(PNG, 'image/png'))).status).toBe(401);
    expect((await server.get('/api/photos/not-an-id/0123456789ab')).status).toBe(404);
  });

  it('puts the picture on the leaderboard', async () => {
    const { token, user } = await server.signUp('Meera');
    const { nextOver } = (await server.get('/api/matches/demo')).body;
    await server.post('/api/matches/demo/predictions', { ...nextOver, bucket: '0-5' }, token);
    await server.bowlUntil((ball) => ball.over > nextOver.over);
    await server.get('/api/matches/demo/leaderboard?scope=match');
    await server.put('/api/profile', { avatar: 'mango' }, token);
    const { body } = await server.get('/api/matches/demo/leaderboard?scope=match');
    expect(body.leaderboard[0]).toMatchObject({ userId: user.id, picture: 'avatar:mango' });
  });
});
