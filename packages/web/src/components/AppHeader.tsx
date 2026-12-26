import { useState, type ReactNode } from 'react';
import { Sheet } from './Sheet';
import { Button } from './Button';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { Avatar } from './Avatar';
import { BrandMark } from './BrandMark';
import { Icon } from './Icon';

export function AppHeader({ spendingGroup }: { spendingGroup?: string | undefined } = {}): ReactNode {
  const { user, logout, accountUrl, isolated, globalLogoutUrl } = useAuth();
  const [signingOut, setSigningOut] = useState<'closed' | 'choose' | 'waiting' | 'failed'>('closed');
  const busy = signingOut === 'waiting';
  const { pathname } = useLocation();
  const currentTab = pathname === '/' ? 'page' : pathname.startsWith('/groups/') ? 'location' : undefined;
  return (
    <header className="site-header">
      <div className={`site-bar ${spendingGroup ? 'spending-bar' : ''}`}>
        <Link to="/" className="site-brand">
          <BrandMark /> owewell
        </Link>
        {user && (
          <>
            <nav aria-label="Main" className="site-nav">
              <Link to="/" aria-current={currentTab}>
                Your tabs
              </Link>
              {spendingGroup ? (
                <Link to={pathname} className="spending-back" aria-label={`Back to ${spendingGroup}`}>
                  <Icon name="arrow-left" size={15} />
                  <span className="truncate">{spendingGroup}</span>
                </Link>
              ) : (
                <NavLink to="/split">Split a bill</NavLink>
              )}
            </nav>
            <div className="site-account">
              <a href={accountUrl} className="account-link" aria-label={`${user.displayName} account`}>
                <Avatar name={user.displayName} size="sm" />
                <span className="truncate">{user.displayName}</span>
              </a>
              <button
                type="button"
                onClick={() => (isolated ? setSigningOut('choose') : void logout())}
                aria-label="Log out"
                className="logout-button"
              >
                <Icon name="logout" size={17} />
              </button>
            </div>
          </>
        )}
      </div>
      {user && isolated && (
        <Sheet
          open={signingOut !== 'closed'}
          onClose={() => setSigningOut('closed')}
          closeDisabled={busy}
          title="Sign out"
          subtitle="Choose where to sign out on this browser."
        >
          <div className="grid gap-3">
            <p className="text-sm text-muted [overflow-wrap:anywhere]">
              Saved changes waiting to sync stay on this device for {user.email}.
            </p>
            {signingOut === 'failed' && (
              <p role="alert" className="text-sm text-neg">
                Couldn’t sign out. Check your connection and try again.
              </p>
            )}
            <Button
              disabled={busy}
              onClick={() => {
                setSigningOut('waiting');
                void logout().catch(() => setSigningOut('failed'));
              }}
            >
              {busy ? 'Signing out…' : 'Sign out of Owewell only'}
            </Button>
            {!busy && (
              <a
                href={globalLogoutUrl}
                rel="noreferrer"
                className="tap text-center font-semibold text-accent underline"
              >
                Sign out of Accounts and connected apps
              </a>
            )}
          </div>
        </Sheet>
      )}
    </header>
  );
}
