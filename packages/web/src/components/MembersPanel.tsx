import { useLayoutEffect, useState, type FormEvent, type ReactNode } from 'react';
import type { Balance, GroupMember } from '../lib/groups';
import { participantLabels } from '@owewell/shared';
import { MemberSummary } from './MemberRowParts';
import { Icon } from './Icon';
import { useToast } from './Toast';

// Handlers throw; each editor owns the placement of its failure message.

export interface PaymentHandles {
  venmoHandle: string;
  cashappCashtag: string;
  paypalHandle: string;
}

export function MembersPanel({
  members,
  balances,
  currentUserId,
  isOwner,
  hasActivity,
  paymentsRecorded,
  sharingOff = false,
  onRename,
  onSaveHandles,
  onDirtyChange,
  onAdd,
  onRemove,
}: {
  members: GroupMember[];
  balances: Balance[];
  currentUserId: string | undefined;
  isOwner: boolean;
  /** Anything on the ledger at all. Before that, "settled up" would be a lie by omission. */
  hasActivity: boolean;
  /** A payment exists, which freezes the roster: removing re-splits and would invalidate it. */
  paymentsRecorded: boolean;
  sharingOff?: boolean;
  onRename: (memberId: string, name: string) => Promise<void>;
  onSaveHandles: (memberId: string, handles: PaymentHandles) => Promise<void>;
  onDirtyChange?: (dirty: boolean) => void;
  onAdd: (name: string) => Promise<void>;
  /** Owns the confirmation, because the re-split it warns about is the page's business. */
  onRemove: (memberId: string, netCents: number) => Promise<void>;
}): ReactNode {
  const toast = useToast();
  const [newName, setNewName] = useState('');
  const [addError, setAddError] = useState<string | null>(null);
  const [actionsId, setActionsId] = useState<string | null>(null);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [handlesId, setHandlesId] = useState<string | null>(null);
  const [venmo, setVenmo] = useState('');
  const [cashapp, setCashapp] = useState('');
  const [paypal, setPaypal] = useState('');
  const [busy, setBusy] = useState(false);

  const renaming = members.find((member) => member.userId === renamingId);
  const handles = members.find((member) => member.userId === handlesId);
  const dirty =
    !!newName.trim() ||
    (!!renaming && renameDraft !== renaming.displayName) ||
    (!!handles &&
      [venmo, cashapp, paypal].some(
        (value, index) =>
          value !== ([handles.venmoHandle, handles.cashappCashtag, handles.paypalHandle][index] ?? ''),
      ));
  useLayoutEffect(() => onDirtyChange?.(dirty), [dirty, onDirtyChange]);

  function closeEditor(memberId: string): void {
    setActionsId(null);
    setRenamingId(null);
    setHandlesId(null);
    requestAnimationFrame(() => document.getElementById(`member-options-${memberId}`)?.focus());
  }

  const balanceOf = new Map(balances.map((balance) => [balance.userId, balance]));

  async function saveName(memberId: string): Promise<void> {
    const name = renameDraft.trim();
    if (!name || busy) return;
    setBusy(true);
    try {
      await onRename(memberId, name);
      closeEditor(memberId);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not rename them.');
    } finally {
      setBusy(false);
    }
  }

  function startRename(member: GroupMember): void {
    setActionsId(null);
    setRenamingId(member.userId);
    setRenameDraft(member.displayName);
  }

  function startHandles(member: GroupMember): void {
    setActionsId(null);
    setHandlesId(member.userId);
    setVenmo(member.venmoHandle ?? '');
    setCashapp(member.cashappCashtag ?? '');
    setPaypal(member.paypalHandle ?? '');
  }

  async function saveHandles(memberId: string): Promise<void> {
    if (busy) return;
    setBusy(true);
    try {
      await onSaveHandles(memberId, { venmoHandle: venmo, cashappCashtag: cashapp, paypalHandle: paypal });
      closeEditor(memberId);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not save payment handles.');
    } finally {
      setBusy(false);
    }
  }

  async function addMember(event: FormEvent): Promise<void> {
    event.preventDefault();
    const name = newName.trim();
    if (!name || busy) return;
    setBusy(true);
    setAddError(null);
    try {
      await onAdd(name);
      setNewName('');
    } catch (err) {
      setAddError(err instanceof Error ? err.message : 'Could not add them.');
    } finally {
      setBusy(false);
    }
  }

  const names = participantLabels(members);
  const showSplitWarning = hasActivity && !paymentsRecorded && !!newName.trim();

  return (
    <section className="members-panel">
      <form onSubmit={(e) => void addMember(e)} className="member-add">
        <input
          type="text"
          disabled={busy}
          aria-label="Member name to add"
          aria-invalid={!!addError}
          aria-describedby={
            addError ? 'member-add-error' : showSplitWarning ? 'member-split-warning' : undefined
          }
          maxLength={80}
          value={newName}
          onChange={(e) => {
            setNewName(e.target.value);
            setAddError(null);
          }}
          placeholder="Add someone by name"
        />
        <button type="submit" disabled={busy || !newName.trim()}>
          <Icon name="plus" size={16} /> {busy && !renaming && !handles ? 'Saving…' : 'Add'}
        </button>
      </form>
      {addError && (
        <p id="member-add-error" role="alert" className="mt-2 text-sm font-medium text-neg">
          {addError}
        </p>
      )}
      {showSplitWarning && (
        <p id="member-split-warning" className="mt-2 text-xs text-muted">
          Adding someone includes them in open expenses shared by everyone.
        </p>
      )}
      <div className="member-count">
        <strong>
          {members.length} {members.length === 1 ? 'person' : 'people'}
        </strong>
        {hasActivity && <small>Balance</small>}
      </div>
      <ul>
        {members.map((member) => {
          const id = member.userId;
          const balance = balanceOf.get(id);
          const self = id === currentUserId;
          const displayName = names.get(id) ?? member.displayName;
          const open = actionsId === id;
          // Removal re-splits the group's expenses, which could invalidate a recorded payment.
          const canRemove = isOwner && !self && member.role !== 'OWNER' && !paymentsRecorded;
          return (
            <li
              key={id}
              onKeyDown={(event) => {
                if (event.key !== 'Escape' || (!open && renamingId !== id && handlesId !== id)) return;
                event.stopPropagation();
                if (!busy) closeEditor(id);
              }}
            >
              {renamingId === id ? (
                <span className="member-editor flex items-center gap-2">
                  <input
                    disabled={busy}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
                        event.preventDefault();
                        void saveName(id);
                      }
                    }}
                    maxLength={80}
                    value={renameDraft}
                    onChange={(e) => setRenameDraft(e.target.value)}
                    autoFocus
                    aria-label="Member name"
                    className="flex-1"
                  />
                  <button
                    type="button"
                    disabled={busy || !renameDraft.trim()}
                    onClick={() => void saveName(id)}
                    className="text-sm font-medium text-accent"
                  >
                    {busy ? 'Saving…' : 'Save'}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => closeEditor(id)}
                    className="text-sm text-muted"
                  >
                    Cancel
                  </button>
                </span>
              ) : handlesId === id ? (
                <span className="member-editor flex flex-col gap-2">
                  <span className="text-xs font-medium text-muted">
                    {member.displayName}&rsquo;s payment handles
                  </span>
                  <input
                    disabled={busy}
                    value={venmo}
                    onChange={(e) => setVenmo(e.target.value)}
                    placeholder="Venmo username"
                    aria-label="Venmo username"
                    autoFocus
                  />
                  <input
                    disabled={busy}
                    value={cashapp}
                    onChange={(e) => setCashapp(e.target.value)}
                    placeholder="Cash App $cashtag"
                    aria-label="Cash App cashtag"
                  />
                  <input
                    disabled={busy}
                    value={paypal}
                    onChange={(e) => setPaypal(e.target.value)}
                    placeholder="PayPal.me username"
                    aria-label="PayPal.me username"
                  />
                  <span className="flex gap-3 pt-0.5">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void saveHandles(id)}
                      className="text-sm font-medium text-accent"
                    >
                      {busy ? 'Saving…' : 'Save'}
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => closeEditor(id)}
                      className="text-sm text-muted"
                    >
                      Cancel
                    </button>
                  </span>
                </span>
              ) : (
                <MemberSummary
                  member={member}
                  name={displayName}
                  self={self}
                  balance={hasActivity ? balance : undefined}
                  canRemove={canRemove}
                  open={open}
                  disabled={busy || !!renaming || !!handles}
                  onToggle={() => setActionsId(open ? null : id)}
                  onRename={() => startRename(member)}
                  onHandles={() => startHandles(member)}
                  onRemove={() => {
                    document.getElementById(`member-options-${id}`)?.focus();
                    setActionsId(null);
                    void onRemove(id, balance?.netCents ?? 0);
                  }}
                />
              )}
              {open && member.isPlaceholder && !sharingOff && (
                <p className="member-note">
                  <Icon name="link" size={16} />
                  <span>
                    {displayName} can join with the group link
                    {hasActivity && balance ? ' and keep this balance' : ''}.
                  </span>
                </p>
              )}
            </li>
          );
        })}
      </ul>
      {isOwner && paymentsRecorded && (
        <p className="member-note">Members can&rsquo;t be removed once a payment has been recorded.</p>
      )}
    </section>
  );
}
