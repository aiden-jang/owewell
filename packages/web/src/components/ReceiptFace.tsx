import type { ReactNode } from 'react';

export function ReceiptFace({ className = '' }: { className?: string }): ReactNode {
  return (
    <svg
      className={`receipt-face ${className}`}
      viewBox="0 0 72 86"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="2"
      aria-hidden="true"
    >
      <path
        d="M9 5h54v75l-9-5-9 5-9-5-9 5-9-5-9 5V5Z"
        fill="currentColor"
        fillOpacity=".06"
        strokeWidth="1.5"
      />
      <path d="M21 19h30M21 27h18M31 50q5 5 10 0M21 64h30" />
      <path className="receipt-eyes" d="M23 42h3m20 0h3" />
    </svg>
  );
}
