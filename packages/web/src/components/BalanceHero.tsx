import { formatMoney as fmt } from '@owewell/shared';
import { type ReactNode } from 'react';
import { Icon } from './Icon';
import { MemberStrip } from './MemberStrip';
import { MoneyText } from './MoneyText';
import { ReceiptFace } from './ReceiptFace';
import { useToast } from './Toast';
import { useShareAction } from '../lib/useShareAction';
import type { Balance, GroupMember } from '../lib/groups';
import type { Expense } from '../lib/expenses';
import type { Settlement, SuggestedPayment } from '../lib/settlements';

export function BalanceHero({
  groupName,
  balances,
  expenses,
  settlements,
  suggested,
  currentUserId,
  members,
  onOpenMembers,
}: {
  groupName: string;
  balances: Balance[];
  expenses: Expense[];
  settlements: Settlement[];
  /** Outstanding transfers. Empty means the whole group is clear, not just you. */
  suggested: SuggestedPayment[];
  currentUserId: string | undefined;
  members: GroupMember[];
  onOpenMembers: () => void;
}): ReactNode {
  const toast = useToast();
  const memberCount = members.length;
  const { status: balanceShareStatus, share: shareBalance } = useShareAction(toast.error);

  const myNet = balances.find((b) => b.userId === currentUserId)?.netCents ?? 0;
  const settled = myNet === 0;
  const owed = myNet > 0;
  // A brand-new group has no expenses or payments yet, so it gets a "nothing yet" hero rather than
  // being congratulated for settling a tab it never opened.
  const hasActivity = expenses.length > 0 || settlements.length > 0;
  // You can be square while the group still has debts between others, so "all settled" is a
  // question about the outstanding transfers, not about your own balance.
  const groupSettled = suggested.length === 0;
  // The whole group's outstanding money: the sum of every positive balance, which equals what the
  // debtors owe since balances net to zero. Context, so "You're square" does not read as "we are
  // done" while other people still owe each other.
  const totalUnsettled = balances.reduce((sum, b) => sum + Math.max(0, b.netCents), 0);
  const totalSettled = settlements.reduce((sum, s) => sum + s.amountCents, 0);
  // Payments and the outstanding balance describe one journey toward zero. Clamped at 100 because a
  // manual payment can intentionally overpay an earlier split, and a bar past the end would make an
  // otherwise valid ledger look broken.
  const settlementJourney = totalSettled + totalUnsettled;
  const settlementProgress =
    settlementJourney > 0 ? Math.min(100, Math.round((totalSettled / settlementJourney) * 100)) : 0;

  function shareMyBalance(): void {
    if (myNet === 0) return;
    const amount = fmt(Math.abs(myNet));
    void shareBalance({
      title: `${groupName} balance`,
      text:
        myNet > 0
          ? `${groupName}: I’m owed ${amount}. Let’s get it settled in owewell.`
          : `${groupName}: I still owe ${amount}. I’ll send it over.`,
      failureMessage: 'Could not share your balance.',
    });
  }

  return (
    <div className="balance-hero">
      <div className="group-position">
        <p className="text-xs text-muted">
          {!hasActivity
            ? memberCount < 2
              ? 'First, add the people'
              : 'Nothing on the tab yet'
            : settled
              ? groupSettled
                ? 'Everyone is clear'
                : 'Your standing here'
              : owed
                ? "You're owed"
                : 'You owe'}
        </p>
        <p
          className={
            settled
              ? 'balance-status'
              : `group-amount ${owed ? 'text-ink' : 'text-neg'}${fmt(Math.abs(myNet)).length > 9 ? ' balance-amount-long' : ''}`
          }
        >
          {!hasActivity ? (
            memberCount < 2 ? (
              'Just you so far'
            ) : (
              'Nothing yet'
            )
          ) : settled ? (
            groupSettled ? (
              'All settled'
            ) : (
              "You're square"
            )
          ) : (
            <MoneyText cents={Math.abs(myNet)} compactFraction />
          )}
        </p>
        {/* Skipped when you are the sole creditor: this and the figure above print the same number,
          which reads as a rendering fault rather than as context. */}
        {totalUnsettled > 0 && totalUnsettled !== Math.abs(myNet) && (
          <p className="mt-2 text-xs text-faint">{fmt(totalUnsettled)} still unsettled across the group</p>
        )}
        {totalSettled > 0 && <p className="mt-1 text-xs text-faint">{fmt(totalSettled)} settled so far</p>}
        {/* Only once there is progress: gated on "money is in play", the hero carried a permanently
          empty track reading 0%. */}
        {totalSettled > 0 && (
          <div className={groupSettled ? 'sr-only' : 'mt-3 max-w-xs'}>
            <div className="mb-1.5 flex items-center justify-between text-xs text-faint">
              <span>settle-up progress</span>
              <span className="font-medium text-muted">{settlementProgress}%</span>
            </div>
            <div
              className="h-1.5 overflow-hidden rounded-full bg-line"
              role="progressbar"
              aria-label="Settle-up progress"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={settlementProgress}
              aria-valuetext={`${settlementProgress}% of recorded settle-up payments complete`}
            >
              <div
                className="h-full rounded-full bg-gradient-to-r from-accent to-pos transition-[width] duration-500"
                style={{ width: `${settlementProgress}%` }}
              />
            </div>
          </div>
        )}
        {hasActivity && groupSettled && (
          <div className="sr-only">
            <span>
              {expenses.length} {expenses.length === 1 ? 'expense' : 'expenses'} · {settlements.length}{' '}
              {settlements.length === 1 ? 'payment' : 'payments'} recorded
            </span>
          </div>
        )}
        {!hasActivity && (
          <p className="mt-2 text-sm text-muted">
            {memberCount < 2
              ? 'Add people by name so you can split expenses together.'
              : 'Add an expense to get the tab going.'}
          </p>
        )}
      </div>
      <MemberStrip members={members} onOpen={onOpenMembers} currentUserId={currentUserId} />
      {hasActivity && !settled && (
        <button
          type="button"
          onClick={shareMyBalance}
          disabled={balanceShareStatus !== null}
          aria-label={balanceShareStatus === null ? 'Send my balance' : undefined}
          title="Send my balance"
          className="tap group-share inline-flex items-center justify-center gap-1 text-xs font-medium text-muted transition hover:text-ink disabled:cursor-default disabled:opacity-70"
        >
          <Icon name="share" size={16} />
          {balanceShareStatus === 'sharing'
            ? 'Opening…'
            : balanceShareStatus === 'shared'
              ? 'Balance shared'
              : balanceShareStatus === 'copied'
                ? 'Balance copied'
                : null}
        </button>
      )}
      <ReceiptFace className="balance-receipt" />
    </div>
  );
}
