import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { BrandMark } from './BrandMark';

export function PublicHeader(): ReactNode {
  const { login, signup, loading, sessionError } = useAuth();
  return (
    <header className="site-header">
      <div className="site-bar">
        <Link to="/split" className="site-brand">
          <BrandMark /> owewell
        </Link>
        <div className="site-auth">
          <button
            type="button"
            disabled={loading || sessionError}
            onClick={() => login(window.location.origin)}
          >
            Sign in
          </button>
          <button
            type="button"
            className="signup-action"
            disabled={loading || sessionError}
            onClick={() => signup(window.location.origin)}
          >
            Get started
          </button>
        </div>
      </div>
    </header>
  );
}
