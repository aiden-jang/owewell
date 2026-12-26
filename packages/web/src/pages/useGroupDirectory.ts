import { useMemo, useState } from 'react';
import type { GroupSummary } from '../lib/groups';

type Direction = 'all' | 'owe' | 'owed';

function recentFirst(a: GroupSummary, b: GroupSummary): number {
  return Date.parse(b.lastActivityAt) - Date.parse(a.lastActivityAt);
}

export function useGroupDirectory(groups: GroupSummary[] | null) {
  const [query, setQuery] = useState('');
  const [direction, setDirection] = useState<Direction>('all');
  const { active, archived } = useMemo(() => {
    const active = (groups ?? []).filter((group) => !group.archived).sort(recentFirst);
    const archived = (groups ?? []).filter((group) => group.archived).sort(recentFirst);
    return { active, archived };
  }, [groups]);

  const term = query.trim().toLowerCase();
  function matches(group: GroupSummary): boolean {
    if (direction === 'owe' && group.netCents >= 0) return false;
    if (direction === 'owed' && group.netCents <= 0) return false;
    return group.name.toLowerCase().includes(term);
  }
  const visibleGroups = active.filter(matches);
  const archivedGroups = archived.filter(matches);
  return {
    active,
    visibleGroups,
    archivedGroups,
    query,
    setQuery,
    direction,
    setDirection,
    filtering: !!term || direction !== 'all',
    showSearch: (groups?.length ?? 0) > 1 || !!query || direction !== 'all',
  };
}
