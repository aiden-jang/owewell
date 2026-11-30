import { formatMoney as fmt, participantLabels } from '@owewell/shared';
import { PrintRecap } from '../components/PrintRecap';
import { usePageTitle } from '../hooks/usePageTitle';
import { GroupShell, GroupLoadingState } from '../components/GroupShell';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ExpenseEditorSheets } from '../components/ExpenseEditorSheets';
import { useGroupActions } from '../lib/useGroupActions';
import { Icon } from '../components/Icon';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useAuth } from '../auth/AuthContext';
import { InviteLink } from '../components/InviteLink';
import { GroupOutbox } from '../components/GroupOutbox';
import { Sheet } from '../components/Sheet';
import { AddExpenseSheet } from '../components/AddExpenseSheet';
import { RecordPaymentForm, type PaymentPartiesPreset } from '../components/RecordPaymentForm';
import { SettleUpPanel } from '../components/SettleUpPanel';
import { MembersPanel } from '../components/MembersPanel';
import { ActivityFeed } from '../components/ActivityFeed';
import { BalanceHero } from '../components/BalanceHero';
import { WrappedRecap } from '../components/WrappedRecap';
import { SpendBreakdown } from '../components/SpendBreakdown';
import { FrontingInsight } from '../components/FrontingInsight';
import { GroupHeader } from '../components/GroupHeader';
import { activityCsv, csvFileName } from '../lib/activityCsv';
import { useToast } from '../components/Toast';
import { groupsApi, type Balance, type GroupSummary } from '../lib/groups';
import { useGroupLedger } from '../lib/useGroupLedger';
import { useInviteLink } from '../lib/useInviteLink';
import { liveReceipt } from '../lib/settlementReceipt';
import { SettlementReceipt } from '../components/SettlementReceipt';
import { buildGroupRecap } from '../lib/groupRecap';

export function GroupDetailPage(): ReactNode {
  const { id = '' } = useParams();
  return <GroupDetailContent key={id} id={id} />;
}

function GroupDetailContent({ id }: { id: string }): ReactNode {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [query] = useSearchParams();
  const showingBalances = query.get('view') === 'balances';
  const toast = useToast();
  const ledger = useGroupLedger(id, user?.id);
  const {
    group,
    balances,
    expenses,
    settlements,
    suggested,
    notFound,
    loadFailed,
    pendingRows,
    pendingDeletes,
    pendingEdits,
    load,
    refreshLedger,
    showSavedExpense,
    refreshPending,
    pendingCount,
    outboxSync,
  } = ledger;
  usePageTitle(group?.name ?? 'Opening group');
  const [sheetOpen, setSheetOpen] = useState(false);
  const [membersOpen, setMembersOpen] = useState(false);
  const [membersDirty, setMembersDirty] = useState(false);
  // All the viewer's groups, for the header switcher. Fetched once; the list rarely changes.
  const [allGroups, setAllGroups] = useState<GroupSummary[]>([]);
  const [categoryFilter, setCategoryFilter] = useState<string | null>(null);
  const [detailExpenseId, setDetailExpenseId] = useState<string | null>(null);
  const visibleExpenses = expenses.filter((expense) => !pendingDeletes.has(expense.id));
  const [paymentOpen, setPaymentOpen] = useState<{ preset?: PaymentPartiesPreset } | null>(null);
  const paymentBeforeRef = useRef<Balance[] | null>(null);

  useEffect(() => {
    groupsApi
      .list(user?.id)
      .then((gs) => setAllGroups(gs.filter((g) => !g.archived)))
      .catch(() => undefined);
  }, [user?.id]);

  const invite = useInviteLink(group, user?.id);
  const {
    settling,
    paymentReceipt,
    setPaymentReceipt,
    newShareLink,
    turnOffShareLink,
    markPaid,
    finishManualPayment,
    deleteExpense,
    toggleArchive,
    undoSettlement,
    renameGroup,
    deleteGroup,
    removeFromGroup,
    renameMember,
    saveMemberHandles,
    addMember,
  } = useGroupActions(id, ledger, invite, user?.id);

  if (loadFailed || notFound || !group) {
    return <GroupLoadingState loadFailed={loadFailed} notFound={notFound} onRetry={() => void load()} />;
  }

  const ledgerNames = participantLabels(balances);
  const nameOf = (userId: string): string =>
    ledgerNames.get(userId) ?? group.members.find((m) => m.userId === userId)?.displayName ?? 'Someone';
  const detailExpense = visibleExpenses.find((e) => e.id === detailExpenseId) ?? null;
  const isOwner = group.members.find((m) => m.userId === user?.id)?.role === 'OWNER';
  // You can be square while the group still has debts between others, so "all settled" is about the
  // outstanding transfers rather than about any one person. The hero derives its own copy of this
  // from the same array; here it decides whether there is a wrapped recap to offer at all.
  const groupSettled = suggested.length === 0;
  // Derived rather than cleared by hand, so every path that removes a settlement gets it for free.
  const receipt = liveReceipt(paymentReceipt, settlements);
  const hasActivity = expenses.length > 0 || settlements.length > 0;
  const needsPeople = !hasActivity && group.members.length === 1;
  const groupRecap = groupSettled && expenses.length > 0 ? buildGroupRecap(expenses, settlements) : null;

  function openPayment(preset?: PaymentPartiesPreset): void {
    paymentBeforeRef.current = balances;
    setPaymentOpen(preset ? { preset } : {});
  }

  function exportActivity(): void {
    if (!group) return;
    const href = URL.createObjectURL(
      // BOM keeps names and descriptions with emoji/non-Latin characters intact in desktop Excel.
      new Blob(['\uFEFF', activityCsv({ expenses, settlements, balances, nameOf, fmt })], {
        type: 'text/csv;charset=utf-8',
      }),
    );
    const link = document.createElement('a');
    link.href = href;
    link.download = csvFileName(group.name, new Date());
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(href), 0);
    toast.success('Activity exported as a CSV.');
  }

  return (
    <GroupShell>
      <PrintRecap ledger={ledger} />
      <GroupHeader
        groupId={id}
        groupName={group.name}
        archived={group.archived}
        isOwner={isOwner}
        groups={allGroups}
        onSwitchGroup={(next) => navigate(`/groups/${next}`)}
        onRename={renameGroup}
        onToggleArchive={toggleArchive}
        onDelete={deleteGroup}
        onInvite={() => {
          void invite.reveal().then(() => {
            requestAnimationFrame(() => document.getElementById('group-invite')?.focus());
          });
        }}
        inviteBusy={invite.changing}
        inviteOff={invite.sharingOff}
        onExport={exportActivity}
        onPrint={() => window.print()}
        onOpenMembers={() => setMembersOpen(true)}
      />

      <GroupOutbox
        key={user?.id}
        group={group}
        ownerId={user?.id}
        count={pendingCount}
        sync={outboxSync}
        onSaved={(saved) => {
          showSavedExpense(saved);
          void refreshLedger();
          toast.success('Saved the corrected expense.');
        }}
      />

      {receipt && (
        <SettlementReceipt
          receipt={receipt}
          onClose={() => setPaymentReceipt(null)}
          onUndo={() => undoSettlement(receipt.settlement.id)}
        />
      )}

      <div className="group-overview">
        <BalanceHero
          groupName={group.name}
          balances={balances}
          expenses={expenses}
          settlements={settlements}
          suggested={suggested}
          currentUserId={user?.id}
          members={group.members}
          onOpenMembers={() => setMembersOpen(true)}
        />
        <div className="group-primary-actions">
          {needsPeople && (
            <button type="button" className="btn-gradient group-primary" onClick={() => setMembersOpen(true)}>
              <Icon name="users" size={17} /> Add people
            </button>
          )}
          <button
            type="button"
            onClick={() => setSheetOpen(true)}
            data-focus-return="add-expense"
            className={`group-primary ${needsPeople ? 'group-secondary' : 'btn-gradient'}`}
          >
            <Icon name="plus" size={18} /> Add expense
          </button>
          {groupRecap && !showingBalances && (
            <Link to={{ search: '?view=balances' }} className="group-primary group-secondary">
              View recap
            </Link>
          )}
        </div>
      </div>

      <nav className="group-views" aria-label="Group views">
        <Link to={{ search: '' }} aria-current={!showingBalances ? 'page' : undefined}>
          Activity
        </Link>
        <Link to={{ search: '?view=balances' }} aria-current={showingBalances ? 'page' : undefined}>
          Balances
        </Link>
        <button type="button" onClick={() => setMembersOpen(true)}>
          People
        </button>
      </nav>
      <div id="group-activity" className="min-w-0" hidden={showingBalances}>
        <ActivityFeed
          expenses={expenses}
          settlements={settlements}
          members={group.members}
          currentUserId={user?.id}
          pendingRows={pendingRows}
          pendingDeletes={pendingDeletes}
          pendingEdits={pendingEdits}
          categoryFilter={categoryFilter}
          onCategoryFilter={setCategoryFilter}
          onOpenExpense={setDetailExpenseId}
          onUndoSettlement={undoSettlement}
          breakdown={
            <SpendBreakdown
              expenses={visibleExpenses}
              categoryFilter={categoryFilter}
              onSelectCategory={setCategoryFilter}
            />
          }
        />
        {expenses.length > 0 && group.members.length > 1 && (
          <div className="mt-5">
            <FrontingInsight balances={balances} expenseCount={expenses.length} />
          </div>
        )}
      </div>
      <div id="group-balances" hidden={!showingBalances}>
        {suggested.length > 0 ? (
          <SettleUpPanel
            group={group}
            suggested={suggested}
            balances={balances}
            settling={settling}
            onMarkPaid={(payment, method) =>
              markPaid(payment, method, () => openPayment({ ...payment, method }))
            }
            viewerId={user?.id}
            onRecordAnother={() => openPayment()}
          />
        ) : (
          <p className="text-sm text-muted">
            {hasActivity ? 'No payments left to settle.' : 'Balances appear after the first expense.'}
          </p>
        )}
        {groupRecap && (
          <WrappedRecap
            groupName={group.name}
            recap={groupRecap}
            settlements={settlements}
            memberCount={group.members.length}
          />
        )}
      </div>

      {invite.link && (
        <section id="group-invite" tabIndex={-1} aria-label="Group invite link">
          <InviteLink
            link={invite.link}
            copied={invite.copied}
            changing={invite.changing}
            onCopy={() => void invite.copy()}
            isOwner={isOwner}
            onRotate={() => void newShareLink()}
            onRevoke={() => void turnOffShareLink()}
            headline="Invite people to this group"
            hint="Anyone with the link can view the group. People you’ve added by name can find their name and sign in to join."
          />
        </section>
      )}
      {invite.sharingOff && !invite.link && (
        <p className="text-sm text-muted" role="status">
          {isOwner ? 'The invite link is off.' : 'The owner turned off the invite link.'}
        </p>
      )}

      <Sheet
        open={membersOpen}
        onClose={() => {
          setMembersOpen(false);
          setMembersDirty(false);
        }}
        title="Members"
        unsavedChanges={membersDirty}
      >
        <MembersPanel
          key={group.id}
          members={group.members}
          balances={balances}
          currentUserId={user?.id}
          isOwner={isOwner}
          hasActivity={hasActivity}
          paymentsRecorded={settlements.length > 0}
          onRename={renameMember}
          onSaveHandles={saveMemberHandles}
          onDirtyChange={setMembersDirty}
          onAdd={addMember}
          onRemove={removeFromGroup}
        />
      </Sheet>

      <AddExpenseSheet
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        groupId={group.id}
        ownerId={user?.id}
        members={group.members}
        onCreated={(saved, mode) => {
          setSheetOpen(false);
          toast.success(mode === 'itemized' ? 'Receipt added to the tab.' : 'Added to the tab.');
          showSavedExpense(saved);
          void refreshLedger();
        }}
        onQueued={(description) => {
          setSheetOpen(false);
          refreshPending();
          toast.success(`Kept "${description}". It goes out when you have signal.`);
        }}
      />

      <Sheet
        open={paymentOpen !== null}
        onClose={() => setPaymentOpen(null)}
        title="Record payment"
        protectChanges
      >
        <RecordPaymentForm
          groupId={group.id}
          ownerId={user?.id}
          members={group.members}
          balances={balances}
          defaultFromId={user?.id}
          preset={paymentOpen?.preset}
          suggestions={suggested}
          onQueued={(summary) => {
            setPaymentOpen(null);
            refreshPending();
            toast.success(`Payment ${summary} is queued on this device. Balances update after it syncs.`);
          }}
          onRecorded={(settlement) => {
            setPaymentOpen(null);
            const beforeBalances = paymentBeforeRef.current ?? balances;
            paymentBeforeRef.current = null;
            void finishManualPayment(settlement, beforeBalances);
          }}
        />
      </Sheet>

      <ExpenseEditorSheets
        group={group}
        detailExpense={detailExpense}
        viewerId={user?.id}
        locked={settlements.length > 0}
        onCloseDetail={() => setDetailExpenseId(null)}
        onDelete={deleteExpense}
        onSaved={(saved, message) => {
          toast.success(message);
          showSavedExpense(saved);
          void refreshLedger();
        }}
        onQueued={(description) => {
          refreshPending();
          toast.success(`Your change to "${description}" goes out when you have signal.`);
        }}
      />
    </GroupShell>
  );
}
