import { loginUrl, signupUrl } from '@aidenjang/auth-client';
import { startAppSignIn } from '@aidenjang/auth-client/app-session';
import { AUTH_ORIGIN } from '../lib/api';

const pending = 'owewell:sign-in-return';

function localPath(value: string): string {
  const target = new URL(value, window.location.origin);
  if (
    target.origin !== window.location.origin ||
    target.username ||
    target.password ||
    target.pathname.startsWith('//') ||
    target.pathname.startsWith('/auth/')
  )
    throw new Error('Invalid Owewell return');
  return target.pathname + target.search + target.hash;
}

export async function signIn(isolated: boolean, signup: boolean, destination = window.location.href) {
  const path = localPath(destination);
  if (isolated) return startAppSignIn(AUTH_ORIGIN, path);

  // Legacy Accounts needs a return URL. Keep invitation tokens and draft IDs in this tab.
  const marker = crypto.randomUUID();
  sessionStorage.setItem(pending, JSON.stringify({ marker, path, expiresAt: Date.now() + 30 * 60_000 }));
  const resume = new URL('/', window.location.origin);
  resume.searchParams.set('resume', marker);
  window.location.assign((signup ? signupUrl : loginUrl)(AUTH_ORIGIN, resume.href));
}

export function resumeSignIn() {
  const url = new URL(window.location.href);
  if (url.pathname !== '/' || !url.searchParams.has('resume')) return;
  let destination = '/';
  try {
    const raw = sessionStorage.getItem(pending);
    if (raw) {
      const record = JSON.parse(raw);
      if (record.marker === url.searchParams.get('resume')) {
        sessionStorage.removeItem(pending);
        if (record.expiresAt > Date.now() && typeof record.path === 'string')
          destination = localPath(record.path);
      }
    }
  } catch {
    // Storage can be revoked while the visitor is at Accounts.
  }
  window.history.replaceState(null, '', destination);
}

export async function signOutHere() {
  const res = await fetch('/auth/logout', {
    method: 'POST',
    credentials: 'same-origin',
    referrerPolicy: 'origin',
    cache: 'no-store',
    redirect: 'error',
  });
  if (!res.ok || (await res.json())?.ok !== true) throw new Error('Sign-out unavailable');
  try {
    localStorage.setItem('owewell:sign-out', crypto.randomUUID());
  } catch {
    // Tabs also refresh when focused.
  }
}
