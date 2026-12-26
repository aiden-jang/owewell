import { useLayoutEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import { useAsyncScope } from '../lib/useAsyncScope';
import { useConfirm } from '../components/Confirm';
import { useToast } from '../components/Toast';
import { groupsApi, type GroupSummary } from '../lib/groups';

export function useBulkGroupActions(
  selected: ReadonlyArray<Pick<GroupSummary, 'id' | 'isOwner' | 'archived'>>,
  setGroups: Dispatch<SetStateAction<GroupSummary[] | null>>,
  exitSelect: () => void,
  ownerId?: string,
) {
  const confirm = useConfirm();
  const toast = useToast();
  const [bulkBusy, setBulkBusy] = useState(false);

  const { captureScope } = useAsyncScope(ownerId);
  const ids = selected.map((g) => g.id).sort();
  const canDelete = selected.every((g) => g.isOwner && !g.archived);

  // A refresh can change the selected groups or their ownership while the dialog is open.
  const selectionKey = JSON.stringify([ownerId, ids, canDelete]);
  const confirmation = useRef<AbortController | null>(null);
  useLayoutEffect(() => {
    const controller = new AbortController();
    confirmation.current = controller;
    return () => controller.abort();
  }, [selectionKey]);

  async function updateGroups(action: 'archive' | 'delete'): Promise<void> {
    if (bulkBusy || !ownerId || !ids.length || selected.some((g) => g.archived)) return;
    const current = captureScope(ownerId);
    setBulkBusy(true);
    try {
      const results = await Promise.allSettled(
        ids.map(async (id) => {
          if (action === 'archive') await groupsApi.setArchived(id, true, ownerId);
          else await groupsApi.remove(id, ownerId);
        }),
      );
      if (!current()) return;
      const updated = new Set(ids.filter((_, index) => results[index]?.status === 'fulfilled'));
      if (updated.size) {
        setGroups((prev) => {
          if (!prev) return prev;
          return action === 'archive'
            ? prev.map((group) => (updated.has(group.id) ? { ...group, archived: true } : group))
            : prev.filter((group) => !updated.has(group.id));
        });
      }
      const verb = action === 'archive' ? 'Archived' : 'Deleted';
      const changed = `${verb} ${updated.size} ${updated.size === 1 ? 'group' : 'groups'}.`;
      const failed = ids.length - updated.size;
      if (failed === 0) toast.success(changed);
      else if (updated.size === 0) toast.error(`Could not ${action} the selected groups.`);
      else toast.error(`${changed} Could not ${action} ${failed} ${failed === 1 ? 'group' : 'groups'}.`);
    } finally {
      setBulkBusy(false);
      if (current()) exitSelect();
    }
  }

  async function onBulkArchive(): Promise<void> {
    await updateGroups('archive');
  }

  async function onBulkDelete(): Promise<void> {
    const signal = confirmation.current?.signal;
    if (!canDelete || !ids.length || !signal || bulkBusy || !ownerId) return;
    const ok = await confirm({
      title: `Delete ${ids.length} ${ids.length === 1 ? 'group' : 'groups'}?`,
      body: 'This permanently removes them for everyone. It can’t be undone.',
      confirmLabel: 'Delete',
      tone: 'danger',
      signal,
    });
    if (ok && !signal.aborted) await updateGroups('delete');
  }

  return { bulkBusy, onBulkArchive, onBulkDelete };
}
