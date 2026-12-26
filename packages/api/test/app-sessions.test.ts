import { createExecutionContext, env, waitOnExecutionContext } from 'cloudflare:test';
import { afterEach, expect, it, vi } from 'vitest';
import app from '../src/index.js';
import type { Env } from '../src/env.js';

const origin = 'https://owewell.aidenjang.com';
const accounts = 'https://accounts.aidenjang.com';
const authUser = { id: 'accounts-id', email: 'ava@example.test', displayName: 'Ava', emailVerified: true };
const token = 'a'.repeat(43);
const cookie = '__Host-owewell-session=' + token;
const account = () => Response.json({ user: authUser });
type Service = (req: Request) => Promise<Response>;
async function call(
  path: string,
  service: Service = async () => account(),
  options: { cookie?: string; mode?: string | null; body?: object; actor?: string; origin?: string } = {},
) {
  const ctx = createExecutionContext();
  const request = new Request(origin + path, {
    headers: {
      cookie: options.cookie ?? cookie,
      origin: options.origin ?? origin,
      'content-type': 'application/json',
      ...(options.actor ? { 'X-Owewell-Actor': options.actor } : {}),
    },
    ...(options.body ? { method: 'POST', body: JSON.stringify(options.body) } : {}),
  });
  const bindings = {
    ...env,
    AUTH_URL: accounts,
    APP_SESSIONS: options.mode === null ? undefined : (options.mode ?? 'isolated'),
    ACCOUNTS: { fetch: service },
  };
  const res = await app.fetch(request, bindings as unknown as Env, ctx);
  await waitOnExecutionContext(ctx);
  return res;
}
afterEach(() => vi.unstubAllGlobals());

it('ignores a sibling credential in isolated mode even after failure or revocation', async () => {
  const legacy = vi.fn(async () => account());
  vi.stubGlobal('fetch', legacy);
  const stale = 'platform_session=old';
  const absent = await call('/api/me', undefined, { cookie: stale });
  expect(await absent.json()).toEqual({ user: null, sessionMode: 'isolated' });
  for (const [status, error, expected] of [
    [401, 'INVALID_SESSION', 401],
    [403, 'INVALID_CLIENT', 503],
    [503, 'UNAVAILABLE', 503],
  ] as const) {
    const res = await call('/owewell/groups', async () => Response.json({ error }, { status }), {
      cookie: cookie + '; ' + stale,
    });
    expect(res.status).toBe(expected);
    expect(res.headers.get('cache-control')).toContain('no-store');
  }
  expect((await call('/api/me', undefined, { mode: 'unexpected' })).status).toBe(503);
  expect((await call('/api/me', undefined, { mode: null, cookie: stale })).status).toBe(503);
  expect(legacy).not.toHaveBeenCalled();
});

it('binds every write to the owner who prepared it, including retries and invitation claims', async () => {
  const service = vi.fn(async (req: Request) => {
    expect(req.url).toBe('https://accounts.internal/resolve');
    expect(await req.json()).toEqual({ token, clientId: 'owewell' });
    return account();
  });
  const { personId } = await (await call('/api/me', service)).json<{ personId: string }>();
  expect(personId).toBeTruthy();
  for (const actor of ['', 'previous-account']) {
    for (const path of [
      '/api/groups',
      '/owewell/shared/abcd/claim',
      '/api/quick-splits',
      '/api/groups/g/expenses',
    ]) {
      const res = await call(path, service, { body: { name: 'Wrong account' }, actor });
      expect(res.status).toBe(401);
      expect(await res.json()).toEqual({ error: 'ACCOUNT_CHANGED' });
    }
  }
  expect(await env.DB.prepare('SELECT COUNT(*) AS n FROM groups').first('n')).toBe(0);
  const created = await call('/api/groups', service, { body: { name: 'Right owner' }, actor: personId });
  expect(created.status).toBe(201);
  expect(service).toHaveBeenCalledTimes(10);
});

it('keeps private destinations at Owewell and revokes only the child via the private binding', async () => {
  const requests: object[] = [];
  const service = async (req: Request) => {
    requests.push(await req.json<object>());
    return Response.json(req.url.endsWith('/begin') ? { request: 'r'.repeat(43) } : { ok: true });
  };
  const started = await call('/auth/start', service, {
    body: { returnTo: '/s/invitation?claim=seat#private' },
  });
  expect(started.status).toBe(303);
  expect(started.headers.get('location')).toBe(accounts + '/authorize?request=' + 'r'.repeat(43));
  expect(started.headers.get('cache-control')).toContain('no-store');
  expect(started.headers.get('referrer-policy')).toBe('no-referrer');
  expect(started.headers.get('set-cookie')).toContain('__Host-owewell-login-');
  expect(requests).toEqual([
    {
      clientId: 'owewell',
      codeChallenge: expect.any(String),
      state: expect.any(String),
      redirectUri: origin + '/auth/callback',
    },
  ]);
  const other = await call('/auth/logout', service, { origin: 'https://worth.aidenjang.com', body: {} });
  expect(other.status).toBe(403);
  expect(requests.length).toBe(1);
  const logout = await call('/auth/logout', service, { body: {} });
  expect(logout.status).toBe(200);
  expect(requests.at(-1)).toEqual({ clientId: 'owewell', token });
  expect(logout.headers.get('set-cookie')).toContain('__Host-owewell-session=; Max-Age=0');
  const bad = await call('/auth/callback?code=wrong', service);
  expect(bad.status).toBe(400);
  expect(bad.headers.get('cache-control')).toContain('no-store');
  expect(bad.headers.get('referrer-policy')).toBe('no-referrer');
});

it('returns to the private seat only after exchange and clears its flow cookie', async () => {
  const returnTo = '/s/invite?claim=seat#private';
  let state = '';
  const begin = await call(
    '/auth/start',
    async (req) => {
      state = (await req.json<{ state: string }>()).state;
      return Response.json({ request: 'r'.repeat(43) });
    },
    { cookie: '', body: { returnTo } },
  );
  const flow = begin.headers.get('set-cookie')!.split(';')[0]!;
  const code = 'c'.repeat(43);
  const exchange = vi.fn(async (req: Request) => {
    expect(req.url).toBe('https://accounts.internal/exchange');
    expect(await req.json()).toEqual({
      clientId: 'owewell',
      state,
      code,
      codeVerifier: expect.any(String),
      redirectUri: origin + '/auth/callback',
    });
    return Response.json({ token, expiresAt: new Date(Date.now() + 60_000).toISOString() });
  });
  const path = '/auth/callback?state=' + state + '&code=' + code;
  const switched = await call(path, exchange, { cookie: cookie + '; ' + flow });
  expect(switched.status).toBe(400);
  expect(exchange).not.toHaveBeenCalled();

  const completed = await call(path, exchange, { cookie: flow });
  expect(completed.status).toBe(303);
  expect(exchange).toHaveBeenCalledOnce();
  expect(completed.headers.get('location')).toBe(origin + returnTo);
  expect(completed.headers.get('cache-control')).toContain('no-store');
  expect(completed.headers.get('referrer-policy')).toBe('no-referrer');
  expect(completed.headers.getAll('Set-Cookie')).toEqual([
    expect.stringContaining(cookie + '; Expires='),
    expect.stringContaining('__Host-owewell-login-' + state + '=; Max-Age=0'),
  ]);
});
