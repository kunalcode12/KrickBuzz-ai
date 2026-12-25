import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ADMIN, startServer, type TestServer } from './support/server';

let server: TestServer;
beforeAll(async () => {
  server = await startServer();
});
afterAll(() => server.close());

const person = { email: 'asha@test.dev', password: 'correct horse', name: 'Asha' };

describe('health', () => {
  it('answers exactly what the contract asks for', async () => {
    const { status, body } = await server.get('/api/health');
    expect(status).toBe(200);
    expect(body).toEqual({ status: 'ok' });
  });
});

describe('sign up and log in', () => {
  it('returns a token and the user, without the password', async () => {
    const { status, body } = await server.post('/api/auth/signup', person);
    expect(status).toBe(201);
    expect(body.token).toEqual(expect.any(String));
    expect(body.user).toEqual({
      id: expect.any(String),
      email: person.email,
      name: person.name,
      role: 'fan',
    });
  });

  it('logs in with the right password, whatever the case of the email', async () => {
    const { status, body } = await server.post('/api/auth/login', {
      email: ' ASHA@test.dev ',
      password: person.password,
    });
    expect(status).toBe(200);
    const me = await server.get('/api/auth/me', body.token);
    expect(me.body.user.email).toBe(person.email);
  });

  it('gives the same answer for a wrong password and an unknown email', async () => {
    const wrong = await server.post('/api/auth/login', { ...person, password: 'nope nope' });
    const unknown = await server.post('/api/auth/login', { ...person, email: 'who@test.dev' });
    expect(wrong.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect(wrong.body).toEqual(unknown.body);
  });

  it('refuses an email that is already taken', async () => {
    const { status, body } = await server.post('/api/auth/signup', person);
    expect(status).toBe(409);
    expect(body.error.code).toBe('EMAIL_TAKEN');
  });

  it('creates one account when the same sign-up arrives ten times at once', async () => {
    const same = { ...person, email: 'twins@test.dev' };
    const replies = await Promise.all(
      Array.from({ length: 10 }, () => server.post('/api/auth/signup', same)),
    );
    expect(replies.filter((r) => r.status === 201)).toHaveLength(1);
    expect(replies.filter((r) => r.status === 409)).toHaveLength(9);
  });

  it('explains what is wrong with each field', async () => {
    const { status, body } = await server.post('/api/auth/signup', { email: 'x', password: '1' });
    expect(status).toBe(400);
    expect(Object.keys(body.error.fields).sort()).toEqual(['email', 'name', 'password']);
  });

  it('stops guessing after ten wrong passwords', async () => {
    const guess = { email: 'target@test.dev', password: 'a guess' };
    for (let i = 0; i < 10; i++)
      expect((await server.post('/api/auth/login', guess)).status).toBe(401);
    const { status, headers } = await server.post('/api/auth/login', guess);
    expect(status).toBe(429);
    expect(Number(headers.get('retry-after'))).toBeGreaterThan(0);
  });
});

describe('roles', () => {
  it('ignores a role sent with the sign-up', async () => {
    const sneaky = { email: 'sneaky@test.dev', password: 'let me in!', name: 'S', role: 'admin' };
    const { body } = await server.post('/api/auth/signup', sneaky);
    expect(body.user.role).toBe('fan');
    const attempt = await server.post('/api/matches/demo/simulate', {}, body.token);
    expect(attempt.status).toBe(403);
  });

  it('lets only an admin bowl a ball', async () => {
    const { token } = await server.signUp();
    expect((await server.post('/api/matches/demo/simulate')).status).toBe(401);
    expect((await server.post('/api/matches/demo/simulate', {}, token)).status).toBe(403);
    expect((await server.post('/api/matches/demo/simulate', {}, 'not.a.token')).status).toBe(401);

    const admin = await server.post('/api/auth/login', ADMIN);
    expect(admin.body.user.role).toBe('admin');
    const bowled = await server.post('/api/matches/demo/simulate', undefined, admin.body.token);
    expect(bowled.status).toBe(200);
    expect(bowled.body.balls).toHaveLength(1);
    expect(bowled.body.balls[0]).toMatchObject({ type: 'ball', seq: 1 });

    const six = await server.post(
      '/api/matches/demo/simulate',
      { balls: 2, outcome: 'six' },
      admin.body.token,
    );
    expect(six.body.balls.map((b: { runs: number }) => b.runs)).toEqual([6, 6]);
  });

  it('shows the server status to an admin only', async () => {
    const { token } = await server.signUp();
    expect((await server.get('/api/admin/status')).status).toBe(401);
    expect((await server.get('/api/admin/status', token)).status).toBe(403);
    const admin = await server.post('/api/auth/login', ADMIN);
    const { body } = await server.get('/api/admin/status', admin.body.token);
    expect(body).toMatchObject({ redis: 'off', otherServers: 0, viewers: { here: 0 }, ai: [] });
  });

  it('asks for a login before predicting or chatting', async () => {
    for (const path of ['predictions', 'chat']) {
      expect((await server.post(`/api/matches/demo/${path}`, {})).status).toBe(401);
    }
  });
});

describe('bad requests', () => {
  it('answers broken JSON with 400, not 500', async () => {
    const response = await fetch(`http://${server.address}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{"email": ',
    });
    expect(response.status).toBe(400);
  });

  it('answers an unknown path with 404', async () => {
    expect((await server.get('/api/nothing-here')).status).toBe(404);
    expect((await server.get('/api/matches/nothing')).status).toBe(404);
  });
});
