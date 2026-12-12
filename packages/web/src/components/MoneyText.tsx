import { formatMoney } from '@owewell/shared';
import { useEffect, useRef, useState, type ReactNode } from 'react';

type Props = {
  cents: number;
  className?: string;
  duration?: number;
  compactFraction?: boolean;
};

export function MoneyText({ cents, className = '', duration = 650, compactFraction }: Props): ReactNode {
  const [shown, setShown] = useState(cents);
  const fromRef = useRef(cents);
  const animate = duration > 0 && !globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  useEffect(() => {
    const from = fromRef.current;
    if (!animate || from === cents) {
      fromRef.current = cents;
      setShown(cents);
      return;
    }
    const start = performance.now();
    let frame: number;
    const tick = (now: number): void => {
      const t = Math.min(1, Math.max(0, (now - start) / duration));
      const eased = 1 - Math.pow(1 - t, 3);
      fromRef.current = Math.round(from + (cents - from) * eased);
      setShown(fromRef.current);
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [animate, cents, duration]);

  const amount = formatMoney(animate ? shown : cents);
  const point = compactFraction ? amount.lastIndexOf('.') : -1;
  return (
    <span className={`tnum ${className}`}>
      {point < 0 ? (
        amount
      ) : (
        <>
          {amount.slice(0, point)}
          <span className="money-fraction">{amount.slice(point)}</span>
        </>
      )}
    </span>
  );
}
