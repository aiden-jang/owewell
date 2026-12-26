import type { ReactNode } from 'react';
import { Avatar } from './Avatar';
import type { GroupMember } from '../lib/groups';

/** Past this the stack stops being a glance and starts being a queue. The rest become "+n". */
const SHOWN = 5;

export function MemberStrip({
  members,
  onOpen,
  currentUserId,
}: {
  members: GroupMember[];
  onOpen: () => void;
  currentUserId?: string | undefined;
}): ReactNode {
  const shown = members.slice(0, SHOWN);
  const rest = members.length - shown.length;
  const other =
    members.length === 2 && members.some((m) => m.userId === currentUserId)
      ? members.find((m) => m.userId !== currentUserId)
      : null;
  const label =
    members.length === 1 ? 'Just you' : other ? `You and ${other.displayName}` : `${members.length} people`;

  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={`${members.length} ${members.length === 1 ? 'member' : 'members'}. Open the member list. ${rest > 0 ? `+${rest} ` : ''}${label}`}
      className="tap group balance-members"
    >
      <span className="flex -space-x-1.5">
        {shown.map((member) => (
          <span key={member.userId} className="rounded-full ring-2 ring-card">
            <Avatar name={member.displayName} size="sm" />
          </span>
        ))}
        {rest > 0 && (
          <span className="tnum inline-flex h-6 w-6 items-center justify-center rounded-full bg-surface2 text-2xs font-semibold text-muted ring-2 ring-card">
            +{rest}
          </span>
        )}
      </span>{' '}
      <span className="text-xs font-medium text-muted transition group-hover:text-ink">{label}</span>
    </button>
  );
}
