import type { ReactNode } from 'react';
import { formatMoney } from '@owewell/shared';
import type { Balance, GroupMember } from '../lib/groups';
import { Avatar } from './Avatar';
import { Icon } from './Icon';

// A balance describes the member's net position across the whole group. It need not be a
// transfer to or from the viewer, even when the viewer has the opposite sign.
function MemberBalance({ cents, self }: { cents: number; self: boolean }): ReactNode {
  const position =
    cents > 0
      ? { sign: '+', tone: 'text-pos', label: self ? 'Owed to you' : 'Is owed' }
      : cents < 0
        ? { sign: '−', tone: 'text-neg', label: self ? 'You owe' : 'Owes' }
        : { sign: '', tone: 'text-muted', label: 'Settled up' };
  return (
    <div className="member-balance tnum">
      <strong className={position.tone}>
        {position.sign}
        {formatMoney(Math.abs(cents))}
      </strong>
      <small>{position.label}</small>
    </div>
  );
}

export function MemberSummary({
  member,
  name,
  self,
  balance,
  canRemove,
  open,
  disabled,
  onToggle,
  onRename,
  onHandles,
  onRemove,
}: {
  member: GroupMember;
  name: string;
  self: boolean;
  balance: Balance | undefined;
  canRemove: boolean;
  open: boolean;
  disabled: boolean;
  onToggle: () => void;
  onRename: () => void;
  onHandles: () => void;
  onRemove: () => void;
}): ReactNode {
  // A named placeholder has no account to manage its own payment handles yet.
  const canSetHandles = self || member.isPlaceholder;
  const hasOptions = canSetHandles || canRemove;
  const role = member.role === 'OWNER' ? 'Group owner' : member.isPlaceholder ? 'Added by name' : 'Member';
  const actionsId = `member-actions-${member.userId}`;

  return (
    <>
      <div className="member-summary" data-self={self}>
        <Avatar name={member.displayName} />
        <div className="member-info">
          <div>
            <strong>
              <bdi>{name}</bdi>
              {self && ' (you)'}
            </strong>
            <small>{role}</small>
          </div>
          {balance && <MemberBalance cents={balance.netCents} self={self} />}
        </div>
        {hasOptions && (
          <button
            type="button"
            className="member-options"
            disabled={disabled}
            onClick={onToggle}
            id={`member-options-${member.userId}`}
            aria-label={`Options for ${name}`}
            aria-expanded={open}
            aria-controls={open ? actionsId : undefined}
          >
            <Icon name="more" size={18} />
          </button>
        )}
      </div>
      {hasOptions && open && (
        <div id={actionsId} role="group" aria-label={`Actions for ${name}`}>
          {balance && (balance.paidCents > 0 || balance.owedCents > 0) && (
            <p className="member-breakdown tnum">
              paid {formatMoney(balance.paidCents)} · share {formatMoney(balance.owedCents)}
            </p>
          )}
          <div className="member-actions">
            {member.isPlaceholder && (
              <button type="button" disabled={disabled} onClick={onRename}>
                <Icon name="pencil" size={16} /> Rename
              </button>
            )}
            {canSetHandles && (
              <button type="button" disabled={disabled} onClick={onHandles}>
                <Icon name="wallet" size={16} /> Payment handles
              </button>
            )}
            {canRemove && (
              <button type="button" disabled={disabled} className="text-neg" onClick={onRemove}>
                <Icon name="trash" size={16} /> Remove
              </button>
            )}
          </div>
        </div>
      )}
    </>
  );
}
