import { useAuth } from '../auth/AuthContext';
import { Button } from '../components/Button';
import { SessionNotice } from '../components/SessionNotice';

export function SignInPage() {
  const { login, loading, sessionError } = useAuth();
  const destination = new URLSearchParams(window.location.hash.slice(1)).get('return_to') ?? '/';
  return (
    <main id="main" tabIndex={-1} className="workspace-width mx-auto w-full max-w-md px-4 py-16">
      <h1 className="text-2xl font-semibold">Sign in to Owewell</h1>
      <p className="mb-4 mt-2 text-muted">
        Use the same account as your original tab. Your edits will be waiting there.
      </p>
      <SessionNotice />
      <Button onClick={() => login(destination)} disabled={loading || sessionError}>
        Continue to Accounts
      </Button>
    </main>
  );
}
