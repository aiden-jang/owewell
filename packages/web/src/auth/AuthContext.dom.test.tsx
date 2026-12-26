import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { AuthProvider, useAuth } from './AuthContext';

/**
 * The session, driven. Seventy lines everything else sits on, and its failures are silent ones: a
 * wrong id matches nobody rather than throwing, and a `loading` that never clears leaves the whole
 * app on a spinner.
 */

const get = vi.fn();
vi.mock('../lib/api', () => ({
  api: { get: (path: string) => get(path) },
  AUTH_ORIGIN: 'https://accounts.example.com',
}));

vi.mock('@aidenjang/auth-client', () => ({
  loginUrl: (origin: string, returnTo: string) => `${origin}/login?next=${encodeURIComponent(returnTo)}`,
  signupUrl: (origin: string, returnTo: string) => `${origin}/signup?next=${encodeURIComponent(returnTo)}`,
  logoutUrl: (origin: string, returnTo: string) => `${origin}/logout?next=${encodeURIComponent(returnTo)}`,
}));

const start = vi.fn();
vi.mock('@aidenjang/auth-client/app-session', () => ({
  startAppSignIn: (...args: unknown[]) => start(...args),
}));

const assign = vi.fn();
function verifyLegacyResume(path: string, destination: string) {
  expect(assign).toHaveBeenCalledOnce();
  const target = new URL(assign.mock.calls[0]![0]);
  expect(target.origin + target.pathname).toBe('https://accounts.example.com' + path);
  const resume = new URL(target.searchParams.get('next')!);
  expect(resume.origin + resume.pathname).toBe('https://owewell.example/');
  const marker = resume.searchParams.get('resume');
  expect(marker).toBeTruthy();
  expect(JSON.parse(sessionStorage.getItem('owewell:sign-in-return')!)).toMatchObject({
    marker,
    path: destination,
  });
  expect(decodeURIComponent(target.href)).not.toContain(destination);
}
const realLocation = window.location;

function Probe(): ReactNode {
  const { user, loading, login, signup, logout, accountUrl, sessionError, retrySession } = useAuth();
  return (
    <div>
      <span data-testid="state">
        {loading ? 'loading' : sessionError ? 'check-failed' : (user?.id ?? 'signed-out')}
      </span>
      <button onClick={() => void retrySession()}>retry</button>
      <span data-testid="account-id">{user?.id}</span>
      <span data-testid="account">{accountUrl}</span>
      <button onClick={() => login()}>login</button>
      <button onClick={() => signup()}>signup</button>
      <button onClick={() => logout()}>logout</button>
      <button onClick={() => login('https://owewell.example/s/tok?claim=u2')}>login-with-return</button>
    </div>
  );
}

async function mount() {
  const user = userEvent.setup();
  render(
    <AuthProvider>
      <Probe />
    </AuthProvider>,
  );
  return user;
}

const state = () => screen.getByTestId('state').textContent;

beforeEach(() => {
  vi.clearAllMocks();
  Object.defineProperty(window, 'location', {
    configurable: true,
    value: {
      assign,
      href: 'https://owewell.example/groups/g1',
      origin: 'https://owewell.example',
    },
  });
});

afterEach(() => {
  Object.defineProperty(window, 'location', { configurable: true, value: realLocation });
});

describe('who the session says you are', () => {
  /*
   * The remapping. Everything downstream compares against person ids, so handing back the auth
   * service's user id would leave every one of those comparisons quietly false.
   */
  it('reports the person id, not the auth service user id', async () => {
    get.mockResolvedValue({
      user: { id: 'auth-user-1', email: 'a@x.com', displayName: 'Aiden' },
      personId: 'person-9',
    });
    await mount();
    await waitFor(() => expect(state()).toBe('person-9'));
  });

  it('keeps the user id when there is no person id to swap in', async () => {
    get.mockResolvedValue({ user: { id: 'auth-user-1', email: 'a@x.com', displayName: 'Aiden' } });
    await mount();
    await waitFor(() => expect(state()).toBe('auth-user-1'));
  });

  it('asks the app’s own origin, not the auth service, who you are', async () => {
    get.mockResolvedValue({ user: null });
    await mount();
    await waitFor(() => expect(get).toHaveBeenCalledWith('/me'));
  });

  it('is signed out when nobody is signed in', async () => {
    get.mockResolvedValue({ user: null });
    await mount();
    await waitFor(() => expect(state()).toBe('signed-out'));
  });

  /*
   * The whole app renders a spinner while `loading` is true, so a rejected /me that never resolved
   * it would be indistinguishable from an app that had hung.
   */
  it('stops loading even when the check fails', async () => {
    get.mockRejectedValue(new Error('offline'));
    await mount();
    expect(state()).toBe('loading');
    await waitFor(() => expect(state()).toBe('check-failed'));
  });

  it('retries an unavailable session check without sending the visitor to sign-in', async () => {
    get.mockRejectedValueOnce(new Error('rate limited')).mockResolvedValue({
      user: { id: 'account', email: 'a@x.com', displayName: 'Aiden' },
      personId: 'person',
    });
    const user = await mount();
    await waitFor(() => expect(state()).toBe('check-failed'));
    await user.click(screen.getByRole('button', { name: /^retry$/ }));
    await waitFor(() => expect(state()).toBe('person'));
    expect(assign).not.toHaveBeenCalled();
  });
});

describe('where each redirect sends you', () => {
  beforeEach(() => get.mockResolvedValue({ user: null }));

  it.each([
    ['login', '/login'],
    ['signup', '/signup'],
  ])('%s comes back to the page you were on', async (button, path) => {
    const user = await mount();
    await waitFor(() => expect(state()).toBe('signed-out'));
    await user.click(screen.getByRole('button', { name: button }));
    verifyLegacyResume(path, '/groups/g1');
  });

  /*
   * Sign-out is the exception: back to the origin, not to the page. Returning a signed-out visitor
   * to a group they can no longer read would bounce them straight back to sign-in.
   */
  it('logout comes back to the front door instead', async () => {
    const user = await mount();
    await waitFor(() => expect(state()).toBe('signed-out'));
    await user.click(screen.getByRole('button', { name: 'logout' }));
    expect(assign).toHaveBeenCalledWith(
      `https://accounts.example.com/logout?next=${encodeURIComponent('https://owewell.example')}`,
    );
  });

  // The share page uses this to carry a seat id through sign-in and finish the claim on the way back.
  it('honours an explicit destination', async () => {
    const user = await mount();
    await waitFor(() => expect(state()).toBe('signed-out'));
    await user.click(screen.getByRole('button', { name: 'login-with-return' }));
    verifyLegacyResume('/login', '/s/tok?claim=u2');
  });

  it('points at the shared account page', async () => {
    await mount();
    expect(screen.getByTestId('account')).toHaveTextContent('https://accounts.example.com/account');
  });
});

describe('app-only sign-in', () => {
  it('hides the previous user if another tab signs out while session checks are unavailable', async () => {
    get.mockResolvedValueOnce({
      user: { id: 'account', email: 'a@x.com', displayName: 'Aiden' },
      personId: 'person',
      sessionMode: 'isolated',
    });
    await mount();
    await waitFor(() => expect(state()).toBe('person'));
    get.mockRejectedValueOnce(new Error('offline'));
    fireEvent(window, new StorageEvent('storage', { key: 'owewell:sign-out' }));
    await waitFor(() => expect(state()).toBe('check-failed'));
    expect(screen.getByTestId('account-id')).toBeEmptyDOMElement();
  });

  it('sends a private return path to the local adapter only', async () => {
    get.mockResolvedValue({ sessionMode: 'isolated', user: null });
    const user = await mount();
    await waitFor(() => expect(state()).toBe('signed-out'));
    await user.click(screen.getByRole('button', { name: 'login-with-return' }));
    expect(start).toHaveBeenCalledWith('https://accounts.example.com', '/s/tok?claim=u2');
    expect(assign).not.toHaveBeenCalled();
  });

  it('keeps the visitor here on a failed begin instead of offering a legacy fallback', async () => {
    get.mockResolvedValue({ sessionMode: 'isolated', user: null });
    start.mockRejectedValueOnce(new Error('unavailable'));
    const user = await mount();
    await waitFor(() => expect(state()).toBe('signed-out'));
    await user.click(screen.getByRole('button', { name: 'login' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Couldn’t start sign-in');
    expect(assign).not.toHaveBeenCalled();
  });
});

describe('using it wrongly', () => {
  // Cheaper to fail here than to debug a component that silently sees no session.
  it('refuses to work outside a provider', () => {
    const Bare = (): ReactNode => {
      useAuth();
      return null;
    };
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(() => render(<Bare />)).toThrow(/within an AuthProvider/);
    quiet.mockRestore();
  });
});
