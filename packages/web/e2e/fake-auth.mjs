// Only Playwright loads this entrypoint. The local HTTP proxy uses a test cookie and
// the real Worker receives HTTPS requests with the same cookie names as production.
import app from '../../api/src/index.ts';
export { GroupRoom } from '../../api/src/index.ts';

const appOrigin = 'https://owewell.aidenjang.com';
const previewOrigin = 'http://localhost:30002';
const users = new Map();
const opaque = () => (crypto.randomUUID() + crypto.randomUUID()).replaceAll('-', '').slice(0, 43);

const accounts = {
  async fetch(request) {
    const { token, clientId } = await request.json();
    if (clientId !== 'owewell') return Response.json({ error: 'INVALID_CLIENT' }, { status: 403 });
    const path = new URL(request.url).pathname;
    if (path === '/begin') return Response.json({ request: opaque() });
    if (path === '/revoke') {
      users.delete(token);
      return Response.json({ ok: true });
    }
    const user = users.get(token);
    if (path !== '/resolve' || !user) return Response.json({ error: 'INVALID_SESSION' }, { status: 401 });
    return Response.json({ user });
  },
};

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname === '/auth/test/session' && request.method === 'POST') {
      const token = opaque();
      users.set(token, {
        id: crypto.randomUUID(),
        displayName: 'Robin',
        email: 'e2e@example.test',
        emailVerified: true,
      });
      return Response.json(
        { ok: true },
        { headers: { 'Set-Cookie': 'owewell_fixture=' + token + '; HttpOnly; Path=/; SameSite=Lax' } },
      );
    }
    const req = new Request(appOrigin + url.pathname + url.search, request);
    if (req.headers.get('origin') === previewOrigin) req.headers.set('origin', appOrigin);
    const token = /(?:^|;\s*)owewell_fixture=([^;]+)/.exec(req.headers.get('cookie') ?? '')?.[1];
    req.headers.delete('cookie');
    if (token) req.headers.set('cookie', '__Host-owewell-session=' + token);
    const result = await app.fetch(
      req,
      { ...env, AUTH_URL: 'https://accounts.aidenjang.com', APP_SESSIONS: 'isolated', ACCOUNTS: accounts },
      ctx,
    );
    if (url.pathname !== '/auth/logout' || !result.ok) return result;
    const headers = new Headers(result.headers);
    headers.set('Set-Cookie', 'owewell_fixture=; HttpOnly; Path=/; Max-Age=0; SameSite=Lax');
    return new Response(result.body, { status: result.status, headers });
  },
};
