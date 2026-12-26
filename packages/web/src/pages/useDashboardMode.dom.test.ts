import { act, renderHook } from '@testing-library/react';
import { beforeEach, expect, test, vi } from 'vitest';
import { useDashboardMode } from './useDashboardMode';
import { useBulkGroupActions } from './useBulkGroupActions';

const confirm = vi.fn<(options: { signal?: AbortSignal }) => Promise<boolean>>();
const toast = { success: vi.fn(), error: vi.fn() };
const { remove, setArchived } = vi.hoisted(() => ({ remove: vi.fn(), setArchived: vi.fn() }));
const apply = vi.fn();

vi.mock('../components/Confirm', () => ({ useConfirm: () => confirm }));
vi.mock('../components/Toast', () => ({ useToast: () => toast }));
vi.mock('../lib/groups', () => ({ groupsApi: { remove, setArchived } }));

const first = { id: 'a', archived: false, isOwner: true };
const second = { ...first, id: 'b' };
const initial = { owner: 'alice', visible: [first, second] };

function selectBoth() {
  const handle = renderHook(
    ({ owner, visible }) => {
      const mode = useDashboardMode(() => {}, visible, owner);
      const selected = visible.filter((g) => mode.selected.has(g.id));
      return { ...mode, ...useBulkGroupActions(selected, apply, mode.exitSelect, owner) };
    },
    { initialProps: initial },
  );
  act(() => {
    handle.result.current.enterSelect();
    handle.result.current.toggleSelected(first.id);
    handle.result.current.toggleSelected(second.id);
  });
  return handle;
}

beforeEach(() => {
  vi.clearAllMocks();
  confirm.mockResolvedValue(true);
});

test('filtering drops hidden selections even after the filter is cleared', async () => {
  const { result, rerender } = selectBoth();
  rerender({ ...initial, visible: [first] });
  rerender(initial);
  expect([...result.current.selected]).toEqual(['a']);
  await act(() => result.current.onBulkArchive());
  expect(setArchived).toHaveBeenCalledExactlyOnceWith('a', true, 'alice');
});

test.each([
  ['removed', { ...initial, visible: [second] }],
  ['archived', { ...initial, visible: [{ ...first, archived: true }, second] }],
  ['no longer owned', { ...initial, visible: [{ ...first, isOwner: false }, second] }],
  ['in another account', { ...initial, owner: 'bob' }],
] satisfies [string, typeof initial][])(
  'cancels a pending delete when a selected group is %s',
  async (_, changed) => {
    const { result, rerender } = selectBoth();
    const deletion = result.current.onBulkDelete();
    rerender(changed);
    await act(() => deletion);
    expect(confirm.mock.calls[0]?.[0].signal?.aborted).toBe(true);
    expect(remove).not.toHaveBeenCalled();
  },
);

test('a refresh that only reorders the groups leaves the confirmation valid', async () => {
  const { result, rerender } = selectBoth();
  const deletion = result.current.onBulkDelete();
  rerender({ ...initial, visible: [second, first] });
  await act(() => deletion);
  expect(remove).toHaveBeenCalledTimes(2);
  expect(remove).toHaveBeenCalledWith('a', 'alice');
  expect(remove).toHaveBeenCalledWith('b', 'alice');
});

test('an account change clears selection and ignores already dispatched responses', async () => {
  const { result, rerender } = selectBoth();
  let archive: Promise<void>;
  act(() => {
    archive = result.current.onBulkArchive();
  });
  rerender({ ...initial, owner: 'bob' });
  expect(result.current.selectMode).toBe(false);
  expect(result.current.selected.size).toBe(0);
  await act(() => archive);
  expect(apply).not.toHaveBeenCalled();
  expect(toast.success).not.toHaveBeenCalled();
});
