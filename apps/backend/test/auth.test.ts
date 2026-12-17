import { createServer, Server } from 'node:http';
import { randomBytes } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthService } from '../src/auth/auth.service';
import type { PrismaService } from '../src/prisma/prisma.service';

vi.mock('better-auth/adapters/prisma', async () => {
  const { memoryAdapter } = await import('better-auth/adapters/memory');
  return { prismaAdapter: () => memoryAdapter({ user: [], account: [], verification: [], session: [] }) };
});

const request = globalThis.fetch;
const origin = 'http://localhost:3000';
const credentials = { email: 'user@example.com', password: 'long-password-42' };
let auth: AuthService;
let server: Server;
let base: string;
const messages: string[] = [];

function post(path: string, data: object, cookie = '') {
  return request(base + '/api/auth/' + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', origin, cookie },
    body: JSON.stringify(data),
  });
}

function link() {
  const url = new URL(messages.at(-1)!.split('\n\n')[1]);
  expect(url.origin).toBe(origin);
  return base + url.pathname + url.search;
}

beforeEach(async () => {
  messages.length = 0;
  vi.stubEnv('NODE_ENV', 'development');
  vi.stubEnv('BETTER_AUTH_URL', origin);
  vi.stubEnv('BETTER_AUTH_SECRET', randomBytes(32).toString('hex'));
  vi.stubEnv('RESEND_API_KEY', 'mock-key');
  for (const provider of ['GITHUB', 'GOOGLE']) {
    vi.stubEnv(provider + '_CLIENT_ID', 'client');
    vi.stubEnv(provider + '_CLIENT_SECRET', 'secret');
  }
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    expect(url).toBe('https://api.resend.com/emails');
    const message = JSON.parse(String(init.body));
    expect(message.to).toEqual([credentials.email]);
    messages.push(message.text);
    return Response.json({ id: 'mock' });
  });
  auth = new AuthService({} as PrismaService);
  server = createServer(auth.handler);
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Missing address');
  base = 'http://127.0.0.1:' + address.port;
});

afterEach(() => {
  server?.close();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('RemoteCN auth', () => {
  it('requires verification, signs in after verification and revokes sessions on reset', async () => {
    const created = await post('sign-up/email', { name: 'Tester', ...credentials });
    expect(created.status).toBe(200);
    expect((await post('sign-in/email', credentials)).status).toBe(403);
    expect(messages).toHaveLength(1);
    const verified = await request(link(), { redirect: 'manual' });
    const cookie = verified.headers.get('set-cookie')?.split(';')[0];
    expect(await auth.current({ cookie })).toMatchObject({ email: credentials.email, proUntil: null });
    await post('request-password-reset', { email: credentials.email, redirectTo: origin + '/reset' });
    expect(messages).toHaveLength(2);
    const reset = await request(link(), { redirect: 'manual' });
    const token = new URL(reset.headers.get('location')!).searchParams.get('token');
    const newPassword = 'changed-password-42';
    expect((await post('reset-password', { token, newPassword })).ok).toBe(true);
    expect(await auth.current({ cookie })).toBeNull();
    expect((await post('sign-in/email', credentials)).ok).toBe(false);
    const signedIn = await post('sign-in/email', { ...credentials, password: newPassword });
    expect(signedIn.ok).toBe(true);
    const fresh = signedIn.headers.get('set-cookie')?.split(';')[0];
    expect(await auth.current({ cookie: fresh })).toMatchObject({ email: credentials.email });
    await post('update-user', { name: 'Updated', proUntil: '2099-01-01T00:00:00Z' }, fresh);
    expect(await auth.current({ cookie: fresh })).toMatchObject({ proUntil: null });
    expect((await post('sign-out', {}, fresh)).ok).toBe(true);
    expect(await auth.current({ cookie: fresh })).toBeNull();
  });

  it('never allows signups to grant Pro or verify themselves', async () => {
    const res = await post('sign-up/email', {
      ...credentials, name: 'Tester', emailVerified: true, proUntil: '2099-01-01T00:00:00Z',
    });
    if (res.ok) {
      const { user } = await res.json();
      expect(user.emailVerified).toBe(false);
      expect(user.proUntil).toBeFalsy();
    } else expect(res.status).toBe(400);
  });

  it.each(['google', 'github'])('uses the registered %s callback and rejects foreign redirects', async provider => {
    const invalid = await post('sign-in/social', { provider, callbackURL: 'https://example.com' });
    expect(invalid.status).toBe(403);
    const result = await post('sign-in/social', { provider, callbackURL: '/' });
    const url = new URL((await result.json()).url);
    expect(url.searchParams.get('redirect_uri')).toBe(origin + '/api/auth/callback/' + provider);
    expect(url.searchParams.get('state')).toBeTruthy();
  });
});
