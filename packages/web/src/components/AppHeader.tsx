import type { ReactNode } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { Avatar } from './Avatar';
import { BrandMark } from './BrandMark';
import { Icon } from './Icon';

export function AppHeader(): ReactNode {
  const { user, logout, accountUrl } = useAuth();
  const { pathname } = useLocation();
  const currentTab = pathname === '/' ? 'page' : pathname.startsWith('/groups/') ? 'location' : undefined;
  return (
    <header className="site-header">
      <div className="site-bar">
        <Link to="/" className="site-brand">
          <BrandMark /> owewell
        </Link>
        {user && (
          <>
            <nav aria-label="Main" className="site-nav">
              <Link to="/" aria-current={currentTab}>
                Your tabs
              </Link>
              <NavLink to="/split">Split a bill</NavLink>
            </nav>
            <div className="site-account">
              <a href={accountUrl} className="account-link" aria-label="Account">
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
