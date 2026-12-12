import type { ReactNode } from 'react';

export function BrandMark({ size }: { size?: number }): ReactNode {
  return (
    <span className="brand-mark" aria-hidden style={size ? { width: size, height: size } : undefined}>
      <svg
        width="65%"
        height="65%"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M5 3h14v18l-3-2-4 2-4-2-3 2V3Z" />
        <path d="M8 7h8M8 11h8M8 15h4" />
      </svg>
    </span>
  );
}
