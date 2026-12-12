import type { ReactNode } from 'react';

export function SplitIntro({ signedIn }: { signedIn: boolean }): ReactNode {
  return (
    <header className="split-intro">
      <h1 className="editorial-title">
        {signedIn ? (
          'Split a bill'
        ) : (
          <>
            Split the bill. <span>Keep the peace.</span>
          </>
        )}
      </h1>
      <p>
        {signedIn ? 'Work out each person’s share.' : 'Dinner, rent, the suspiciously expensive weekend.'}
      </p>
    </header>
  );
}
