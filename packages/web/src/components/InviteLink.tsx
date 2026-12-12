import type { InviteLink as InviteState } from '../lib/useInviteLink';
import { Icon } from './Icon';

type Props = {
  groupName: string;
  invite: Pick<InviteState, 'link' | 'copied' | 'changing' | 'copy' | 'sharingOff' | 'needsPeople'>;
  isOwner: boolean;
  onRotate: () => void;
  onRevoke: () => void;
};

/** The visible link is safe to select manually when clipboard access is unavailable. */
export function InviteLink({ groupName, invite, isOwner, onRotate, onRevoke }: Props) {
  const { link, copied, changing, sharingOff, needsPeople } = invite;
  if (!link) {
    return sharingOff ? (
      <p className="text-sm text-muted" role="status">
        {isOwner ? 'The invite link is off.' : 'The owner turned off the invite link.'}
      </p>
    ) : null;
  }

  return (
    <section id="group-invite" className="invite-panel" tabIndex={-1} aria-label="Group invite link">
      <div className="invite-main">
        <span className="invite-mark">
          <Icon name="link" size={23} />
        </span>
        <div className="min-w-0 flex-1">
          <h2>Invite to {groupName}</h2>
          <p className="mt-2 text-sm text-muted">
            Anyone with this link can view the tab.{needsPeople && ' To join, choose your name and sign in.'}
          </p>
          <div className="invite-copy">
            <input
              readOnly
              disabled={changing}
              value={link}
              onFocus={(event) => event.target.select()}
              aria-label="Share link"
              className="min-w-0 flex-1 truncate rounded-xl border bg-canvas px-3.5 text-ink"
            />
            <button
              type="button"
              onClick={() => void invite.copy()}
              disabled={changing}
              aria-label="Copy invite link"
              className="btn-gradient inline-flex shrink-0 items-center justify-center gap-2 px-4 font-medium transition"
            >
              <Icon name={copied ? 'check' : 'copy'} size={16} />
              {copied ? 'Copied' : 'Copy link'}
            </button>
          </div>
          <p role="status" className={changing ? 'mt-2 text-xs text-muted' : 'sr-only'}>
            {changing ? 'Updating invite link…' : copied ? 'Invite link copied.' : ''}
          </p>
        </div>
      </div>
      {isOwner && (
        <div className="invite-tools">
          <p className="text-xs text-muted">Both actions disable the current link.</p>
          <div className="flex flex-wrap gap-x-5">
            <button type="button" disabled={changing} onClick={onRotate} className="hover:underline">
              Replace link
            </button>
            <button type="button" disabled={changing} onClick={onRevoke} className="text-neg hover:underline">
              Turn off
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
