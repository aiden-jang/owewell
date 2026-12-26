import { useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useDashboardMode } from './useDashboardMode.js';
import { useDashboardGroups } from './useDashboardGroups';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AppHeader } from '../components/AppHeader';
import { Button } from '../components/Button';
import { EmptyState } from '../components/EmptyState';
import { Icon } from '../components/Icon';
import { CreateGroupForm } from '../components/CreateGroupForm';
import { Sheet } from '../components/Sheet';
import { PendingSplitCard } from '../components/PendingSplitCard';
import { BulkGroupBar } from '../components/BulkGroupBar';
import { OutboxNotice } from '../components/OutboxNotice';
import { DashboardDirectory } from '../components/DashboardDirectory';
import { useGroupDirectory } from './useGroupDirectory';
import { DashboardBalance } from '../components/DashboardBalance';
import { SkeletonList } from '../components/Skeleton';
import { useBulkGroupActions } from './useBulkGroupActions';
import { useAuth } from '../auth/AuthContext';
import { groupsApi } from '../lib/groups';
import { usePendingSplits } from './usePendingSplits';
import { queued } from '../lib/outbox';
import { useOutboxSync } from '../lib/useOutboxSync';
import { useAsyncScope } from '../lib/useAsyncScope';
import {
  finishCreateAttempt,
  rememberCreateAttempt,
  type GroupCreateAttempt,
} from '../lib/groupCreateAttempt';
import { ApiError } from '../lib/api';

export function DashboardPage(): ReactNode {
  const { user } = useAuth();
  const ownerId = user?.id;
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const pending = usePendingSplits(ownerId, params.get('split'));
  const { captureScope } = useAsyncScope(ownerId);
  const { groups, loadError, loadGroups, applyGroupChange } = useDashboardGroups(ownerId);
  const [waiting, setWaiting] = useState(0);
  const [creating, setCreating] = useState(false);
  const creatingRef = useRef(false);
  const createAttempt = useRef<GroupCreateAttempt | null>(null);
  const [error, setError] = useState<string | null>(null);
  const directory = useGroupDirectory(groups);
  const { active, visibleGroups } = directory;
  const mode = useDashboardMode(() => setError(null), visibleGroups, ownerId);
  const {
    creatingOpen,
    name,
    setName,
    nameTouched,
    touchName,
    openCreate,
    closeCreate,
    selectMode,
    selected,
    exitSelect,
  } = mode;

  const selectedGroups = visibleGroups.filter((g) => selected.has(g.id));
  const { bulkBusy, onBulkArchive, onBulkDelete } = useBulkGroupActions(
    selectedGroups,
    applyGroupChange,
    exitSelect,
    ownerId,
  );

  const outboxSync = useOutboxSync({
    ownerId,
    onChanged: () => loadGroups(),
    onQueueChanged: () =>
      setWaiting(ownerId ? queued(undefined, ownerId).filter((entry) => !entry.failure).length : 0),
  });

  const { totals, hasActivity, othersStillOwe } = useMemo(() => {
    let hasActivity = false;
    let othersStillOwe = false;
    let owed = 0;
    let owe = 0;
    for (const g of active) {
      if (g.totalSpentCents > 0 || g.netCents !== 0 || g.totalUnsettledCents > 0) hasActivity = true;
      if (g.totalUnsettledCents > 0) othersStillOwe = true;
      if (g.netCents > 0) owed += g.netCents;
      if (g.netCents < 0) owe -= g.netCents;
    }
    return { totals: { owed, owe, net: owed - owe }, hasActivity, othersStillOwe };
  }, [active]);

  async function onCreate(event: FormEvent): Promise<void> {
    event.preventDefault();
    if (creatingRef.current) return;
    if (!name.trim()) {
      touchName();
      return;
    }
    creatingRef.current = true;
    const current = captureScope();
    setCreating(true);
    setError(null);
    try {
      const attempt = rememberCreateAttempt(name.trim(), ownerId, createAttempt.current);
      createAttempt.current = attempt;
      const group = await groupsApi.create(attempt.name, attempt.clientId, ownerId);
      finishCreateAttempt(attempt.clientId);
      createAttempt.current = null;
      if (!current()) return;
      navigate(`/groups/${group.id}`);
    } catch (err) {
      if (current())
        setError(
          err instanceof ApiError && err.status < 500
            ? err.message
            : 'Couldn’t confirm the group was created. Try again with the same name.',
        );
    } finally {
      creatingRef.current = false;
      if (current()) setCreating(false);
    }
  }

  const firstVisit = groups?.length === 0;
  const allOwned = selectedGroups.length > 0 && selectedGroups.every((g) => g.isOwner);
  const createButton = (
    <Button
      block={false}
      type="button"
      aria-haspopup="dialog"
      data-focus-return="create-group"
      className="directory-create"
      onClick={(event) => {
        event.currentTarget.focus({ preventScroll: true });
        openCreate();
      }}
    >
      <Icon name="plus" size={17} /> {firstVisit ? 'Create your first group' : 'New group'}
    </Button>
  );
  const hasUpdates =
    pending.missingResume ||
    pending.visible.length > 0 ||
    waiting > 0 ||
    outboxSync.unassigned > 0 ||
    outboxSync.failed.length > 0 ||
    outboxSync.undoableDeletions.length > 0;
  return (
    <div className="flex-1">
      <AppHeader />
      <main id="main" tabIndex={-1} className={`tabs-page ${selectMode ? 'tabs-selecting' : ''}`}>
        <div className="tabs-intro">
          <h1>Your tabs</h1>
          {groups && !firstVisit && !selectMode && createButton}
        </div>
        {hasUpdates && (
          <section className="tabs-updates" aria-labelledby="dashboard-updates">
            <h2 id="dashboard-updates">Pending changes</h2>
            {pending.missingResume && (
              <p className="text-sm text-muted" role="status">
                That split is no longer waiting to save.
              </p>
            )}
            {pending.visible.map((record) => (
              <PendingSplitCard
                key={record.id}
                pending={record.split}
                busy={pending.savingId !== null}
                saving={pending.savingId === record.id}
                onSave={() => void pending.save(record)}
                onDismiss={() => pending.dismiss(record)}
              />
            ))}

            <OutboxNotice
              count={waiting}
              waitingMessage={
                waiting === 1
                  ? 'One change is waiting for a connection'
                  : `${waiting} changes are waiting for a connection`
              }
              sync={outboxSync}
              groupName={(id) => groups?.find((group) => group.id === id)?.name}
            />
          </section>
        )}
        {loadError && groups === null ? (
          <EmptyState
            tone="problem"
            icon="users"
            title="Couldn't load your groups."
            body="Probably a hiccup on our end, not you."
            action={
              <Button variant="secondary" onClick={() => loadGroups()}>
                Try again
              </Button>
            }
          />
        ) : groups === null ? (
          <SkeletonList rows={3} />
        ) : firstVisit ? (
          <div className="first-group">
            <EmptyState
              tone="invite"
              icon="users"
              title="The calm before the tab."
              action={createButton}
              body="Create a group to start keeping track of shared expenses."
            />
            <p>Dinner, a trip, or everyday life together.</p>
          </div>
        ) : (
          <div className="tabs-layout">
            {active.length > 0 && (
              <DashboardBalance totals={totals} hasActivity={hasActivity} othersStillOwe={othersStillOwe} />
            )}
            <DashboardDirectory directory={directory} mode={mode} busy={bulkBusy} />
          </div>
        )}
      </main>

      <Sheet
        open={creatingOpen}
        onClose={closeCreate}
        title="New group"
        subtitle="Your tabs"
        autoFocusField
        closeDisabled={creating}
      >
        <CreateGroupForm
          name={name}
          nameTouched={nameTouched}
          busy={creating}
          error={error}
          onNameChange={setName}
          onTouch={touchName}
          onSubmit={(event) => void onCreate(event)}
        />
      </Sheet>

      {selectMode && selectedGroups.length > 0 && (
        <BulkGroupBar
          count={selectedGroups.length}
          busy={bulkBusy}
          canDelete={allOwned}
          onArchive={onBulkArchive}
          onDelete={onBulkDelete}
        />
      )}
    </div>
  );
}
