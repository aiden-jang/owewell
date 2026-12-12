import { useEffect, useState, type ReactNode } from 'react';
import { currentTheme, onThemeChange, setTheme } from '../lib/theme';

export function ThemeSwitch(): ReactNode {
  const [theme, setLocal] = useState(currentTheme);
  useEffect(() => onThemeChange(setLocal), []);
  return (
    <span className="palette-switch" role="group" aria-label="Palette">
      <button type="button" onClick={() => setTheme('warm')} aria-pressed={theme === 'warm'}>
        Light
      </button>
      <span aria-hidden>/</span>
      <button type="button" onClick={() => setTheme('dark')} aria-pressed={theme === 'dark'}>
        Dark
      </button>
    </span>
  );
}
