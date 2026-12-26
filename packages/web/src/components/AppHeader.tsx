import type { ReactNode } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { Avatar } from './Avatar';
import { BrandMark } from './BrandMark';
import { Icon } from './Icon';

export function AppHeader({ spendingGroup }: { spendingGroup?: string | undefined } = {}): ReactNode {
  const { user, logout, accountUrl } = useAuth();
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
                onClick={() => void logout()}
                aria-label="Log out"
                className="logout-button"
              >
                <Icon name="logout" size={17} />
              </button>
            </div>
          </>
        )}
      </div>
    </header>
  );
}
