import { createExecutionContext, env, waitOnExecutionContext } from 'cloudflare:test';
import app from '../src/index.js';
import type { Env } from '../src/env.js';
import { afterEach, describe, expect, it, vi } from 'vitest';

/*
 * An auth outage must not read as a sign-out. The web app answers 401 by clearing the user it
 * holds, so returning one for an unreachable auth service logs people out of their own groups
 * and hides ledgers that are perfectly fine.
 */
const AUTH = 'https://accounts.internal';

/* The Worker runs in this isolate, so stubbing fetch here is what it calls. Anything but the auth
   service is a mistake worth failing on rather than quietly letting out to the network. */
function authReplies(status: number, body: unknown): void {
  vi.stubGlobal('fetch', async (input: RequestInfo | URL) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    if (url.origin !== AUTH) throw new Error(`unexpected fetch to ${url.origin}`);
    return new Response(JSON.stringify(body), {
      status,
      headers: { 'content-type': 'application/json' },
    });
  });
}

afterEach(() => vi.unstubAllGlobals());

const cookie = '__Host-owewell-session=' + 'u'.repeat(43);
async function call(path: string, options?: RequestInit) {
  const ctx = createExecutionContext();
  const bindings = {
    ...env,
    APP_SESSIONS: 'isolated',
    AUTH_URL: 'https://accounts.aidenjang.com',
    ACCOUNTS: { fetch: (req: Request) => fetch(req) },
  };
  const response = await app.fetch(
    new Request('https://owewell.aidenjang.com' + path, options),
    bindings as unknown as Env,
    ctx,
  );
  await waitOnExecutionContext(ctx);
  return response;
}
const signedIn = (path: string) => call(path, { headers: { cookie } });

describe('the guard on /owewell', () => {
  it('answers 401 when there is no session', async () => {
    const res = await call('/owewell/groups');
    expect(res.status).toBe(401);
  });

  it('answers 401 when auth rejects the session', async () => {
    authReplies(401, { error: 'INVALID_SESSION' });
    const res = await signedIn('/owewell/groups');
    expect(res.status).toBe(401);
  });

  it('rejects a queued write from a different account before creating a group', async () => {
    authReplies(200, {
      user: { id: 'other-account', email: 'other@example.test', displayName: 'Other', emailVerified: true },
    });
    const res = await call('/api/groups', {
      method: 'POST',
      headers: {
        cookie,
        'content-type': 'application/json',
        'X-Owewell-Actor': 'previous-account',
      },
      body: JSON.stringify({ name: 'Wrong account' }),
    });
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: 'ACCOUNT_CHANGED' });
    expect(
      await env.DB.prepare("SELECT count(*) AS n FROM groups WHERE name = 'Wrong account'").first('n'),
    ).toBe(0);
  });

  it('answers 503, not 401, when auth cannot be reached', async () => {
    authReplies(500, 'down');
    const res = await signedIn('/owewell/groups');
    expect(res.status).toBe(503);
    expect((await res.json<{ error: string }>()).error).toBe('AUTH_UNAVAILABLE');
  });
});

describe.each(['/api/me', '/owewell/me'])('session check at %s', (path) => {
  it.each([500, 503])('reports a retryable failure when Accounts returns %i', async (status) => {
    authReplies(status, 'down');
    const res = await signedIn(path);
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ error: 'AUTH_UNAVAILABLE' });
    expect(res.headers.get('retry-after')).toBe('30');
    expect(res.headers.get('cache-control')).toContain('no-store');
  });

  it('reports a retryable failure when Accounts cannot be reached', async () => {
    vi.stubGlobal('fetch', () => Promise.reject(new TypeError('Network unavailable')));
    const res = await signedIn(path);
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ error: 'AUTH_UNAVAILABLE' });
  });

  it('still recognizes a rejected session as signed out', async () => {
    authReplies(401, { error: 'INVALID_SESSION' });
    const res = await signedIn(path);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ user: null, sessionMode: 'isolated' });
  });
});
