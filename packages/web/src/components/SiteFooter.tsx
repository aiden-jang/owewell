import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { siteFooterLinks } from '@aidenjang/auth-client';
import { AUTH_ORIGIN } from '../lib/api';
import { ThemeSwitch } from './ThemeSwitch';

const links = siteFooterLinks(AUTH_ORIGIN);

export function SiteFooter({ showCalculator }: { showCalculator: boolean }): ReactNode {
  return (
    <footer className="site-footer">
      {links.map((link) => (
        <a
          key={link.href}
          href={link.href}
          {...(link.external ? { target: '_blank', rel: 'noreferrer' } : {})}
        >
          {link.label}
        </a>
      ))}
      {showCalculator && <Link to="/split">Bill calculator</Link>}
      <ThemeSwitch />
    </footer>
  );
}
