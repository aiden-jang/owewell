import { useRef, useState } from 'react';
import type { GroupSummary } from '../lib/groups';
import type { DashboardMode } from '../pages/useDashboardMode';
import type { useGroupDirectory } from '../pages/useGroupDirectory';
import { DashboardGroupCard } from './DashboardGroupCard';
import { Icon } from './Icon';

const filters = [
  ['all', 'All'],
  ['owe', 'You owe'],
  ['owed', 'Owed to you'],
] as const;

export function DashboardDirectory({
  directory,
  mode,
  busy,
}: {
  directory: ReturnType<typeof useGroupDirectory>;
  mode: DashboardMode;
  busy: boolean;
}) {
  const {
    active,
    visibleGroups,
    archivedGroups,
    direction,
    setDirection,
    query,
    setQuery,
    filtering,
    showSearch,
  } = directory;
  const { selectMode, selected, toggleSelected, enterSelect, exitSelect } = mode;
  const [showArchived, setShowArchived] = useState(false);
  const search = useRef<HTMLInputElement>(null);
  const outstanding = visibleGroups.filter((group) => group.netCents !== 0);
  const other = visibleGroups.filter((group) => group.netCents === 0);
  const split = outstanding.length > 0 && other.length > 0;

  function rows(groups: GroupSummary[]) {
    return groups.map((group) => (
      <DashboardGroupCard
        key={group.id}
        group={group}
        selectMode={selectMode}
        selected={selected.has(group.id)}
        selectionDisabled={busy}
        onToggle={toggleSelected}
      />
    ));
  }

  return (
    <section className="directory" aria-labelledby="your-groups">
      <div className="directory-toolbar">
        <h2 id="your-groups">
          Your groups{' '}
          {active.length > 0 && (
            <span className="directory-count">
              {filtering ? `${visibleGroups.length} of ${active.length}` : active.length}
            </span>
          )}
        </h2>
        {(active.length > 0 || selectMode) && (
          <button
            type="button"
            onClick={selectMode ? exitSelect : enterSelect}
            disabled={busy || (!selectMode && !visibleGroups.length)}
            className="directory-select"
          >
            {selectMode ? 'Cancel' : 'Select'}
          </button>
        )}
      </div>
      {showSearch && (
        <div className="directory-tools">
          <label className="directory-search">
            <Icon name="search" size={18} />
            <input
              type="search"
              aria-label="Search groups"
              placeholder="Search groups"
              ref={search}
              value={query}
              disabled={busy}
              onChange={(event) => setQuery(event.target.value)}
            />
          </label>
          <div role="group" aria-label="Filter by balance" className="directory-filters">
            {filters.map(([value, label]) => (
              <button
                key={value}
                type="button"
                aria-pressed={direction === value}
                disabled={busy}
                onClick={() => setDirection(value)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      )}
      <p role="status" className="sr-only">
        {filtering && `${visibleGroups.length} active and ${archivedGroups.length} archived groups match.`}
      </p>
      {split ? (
        <>
          <h3>Open balances</h3>
          <ul className="dashboard-groups">{rows(outstanding)}</ul>
          <h3>Other groups</h3>
          <ul className="dashboard-groups">{rows(other)}</ul>
        </>
      ) : visibleGroups.length > 0 ? (
        <ul className="dashboard-groups">{rows(visibleGroups)}</ul>
      ) : (
        <div className="directory-empty">
          <p>{filtering ? 'No active groups match.' : 'No active groups. Your archived ones are below.'}</p>
          {filtering && (
            <button
              type="button"
              className="directory-select"
              disabled={busy}
              onClick={() => {
                setDirection('all');
                setQuery('');
                search.current?.focus();
              }}
            >
              Clear filters
            </button>
          )}
        </div>
      )}
      {archivedGroups.length > 0 && (
        <div className="mt-4">
          <button
            type="button"
            onClick={() => setShowArchived((v) => !v)}
            aria-expanded={showArchived}
            aria-controls={showArchived ? 'archived-groups' : undefined}
            className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-muted transition hover:text-ink"
          >
            <Icon name="archive" size={15} /> Archived ({archivedGroups.length})
            <Icon
              name="chevron-right"
              size={15}
              className={`transition ${showArchived ? 'rotate-90' : ''}`}
            />
          </button>
          {showArchived && (
            <ul id="archived-groups" className="dashboard-groups mt-2.5">
              {rows(archivedGroups)}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}
