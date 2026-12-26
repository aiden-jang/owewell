import type { ReactNode } from 'react';
import { ReceiptFriends } from './ReceiptFriends';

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
      <p>{signedIn ? 'Work out each person’s share.' : 'No account needed to split a bill.'}</p>
      {!signedIn && <ReceiptFriends />}
    </header>
  );
}
