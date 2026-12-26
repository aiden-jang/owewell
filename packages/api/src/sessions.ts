import { resolveSession, type SessionOutcome } from '@aidenjang/auth-client';
import { createAppSession } from '@aidenjang/auth-client/app-session';
import { Hono } from 'hono';
import type { Env } from './env.js';
import { perIp } from './rateLimit.js';

function appSession(env: Env) {
  if (env.APP_SESSIONS !== 'isolated' || !env.ACCOUNTS || env.AUTH_URL !== 'https://accounts.aidenjang.com')
    return null;
  return createAppSession({
    clientId: 'owewell',
    appOrigin: 'https://owewell.aidenjang.com',
    accountsOrigin: env.AUTH_URL,
    service: env.ACCOUNTS,
  });
}

export async function sessionFor(request: Request, env: Env): Promise<SessionOutcome> {
  if (env.APP_SESSIONS === 'legacy') return resolveSession(request, env.AUTH_URL, 'owewell');
  const session = appSession(env);
  return session ? session.resolve(request) : { state: 'unavailable' };
}

export const sessionRoutes = new Hono<{ Bindings: Env }>();
sessionRoutes.use(
  '*',
  perIp((env) => env.API_LIMITER, 'Slow down a moment, then try again.'),
);
sessionRoutes.all('*', (c) => {
  const session = appSession(c.env);
  if (!session) return c.json({ error: 'AUTH_UNAVAILABLE' }, 503);
  switch (c.req.path) {
    case '/auth/start':
      return session.start(c.req.raw);
    case '/auth/callback':
      return session.callback(c.req.raw);
    case '/auth/logout':
      return session.logout(c.req.raw);
    default:
      return c.notFound();
  }
});
