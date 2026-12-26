import { useState } from 'react';
import type { GroupSummary } from '../lib/groups';

// Creation and selection are mutually exclusive so neither mode can hide the other's controls.
export interface DashboardMode {
  creatingOpen: boolean;
  name: string;
  setName: (value: string) => void;
  /** Set once the field has been touched, so "needs a name" appears on demand rather than as a
      scolding the instant the form opens. */
  nameTouched: boolean;
  touchName: () => void;
  openCreate: () => void;
  closeCreate: () => void;

  selectMode: boolean;
  selected: ReadonlySet<string>;
  toggleSelected: (id: string) => void;
  enterSelect: () => void;
  exitSelect: () => void;
}

/** `onCreateToggled` fires whenever the name field opens or closes, which is when the page wants
    anything it was showing about the last attempt cleared. */
export function useDashboardMode(
  onCreateToggled: () => void,
  visibleGroups: ReadonlyArray<Pick<GroupSummary, 'id' | 'archived'>>,
  ownerId?: string,
): DashboardMode {
  const [creatingOpen, setCreatingOpen] = useState(false);
  const [name, setName] = useState('');
  const [nameTouched, setNameTouched] = useState(false);
  const [selection, setSelection] = useState<{ ownerId: string; ids: Set<string> } | null>(null);

  // Drop hidden rows before committing the bulk bar, even if the filter is later cleared.
  if (selection && selection.ownerId !== ownerId) {
    setSelection(null);
  } else if (selection?.ids.size) {
    const ids = new Set(visibleGroups.filter((g) => !g.archived && selection.ids.has(g.id)).map((g) => g.id));
    if (ids.size !== selection.ids.size) setSelection({ ...selection, ids });
  }

  const closeCreate = (): void => {
    setCreatingOpen(false);
    setName('');
    setNameTouched(false);
    onCreateToggled();
  };

  const exitSelect = (): void => {
    setSelection(null);
  };

  return {
    creatingOpen,
    name,
    setName,
    nameTouched,
    touchName: () => setNameTouched(true),
    openCreate: () => {
      exitSelect();
      setNameTouched(false);
      onCreateToggled();
      setCreatingOpen(true);
    },
    closeCreate,
    selectMode: selection !== null,
    selected: selection?.ids ?? new Set(),
    toggleSelected: (id) =>
      setSelection((prev) => {
        if (!prev || prev.ownerId !== ownerId) return prev;
        const ids = new Set(prev.ids);
        if (ids.has(id)) ids.delete(id);
        else ids.add(id);
        return { ...prev, ids };
      }),
    enterSelect: () => {
      closeCreate();
      if (ownerId) setSelection({ ownerId, ids: new Set() });
    },
    exitSelect,
  };
}
