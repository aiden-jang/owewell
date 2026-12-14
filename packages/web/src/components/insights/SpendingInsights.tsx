import { useMemo, useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { categoryMeta, type Balance, type Expense, type GroupDetail } from '@owewell/core';
import { formatMoney as fmt, participantLabels } from '@owewell/shared';
import { spendByCategory, type CategorySpend } from '../../lib/activityFilters';
import { fullDay } from '../../lib/relativeTime';
import {
  spendingDateRange,
  spendingDayLabel,
  spendingDays,
  spendingEntries,
  spendingTotal,
  type SpendingEntry,
} from '../../lib/spendingInsights';
import { Icon } from '../Icon';
import { CategoryChart } from './CategoryChart';
import { MyActivity, WhoPaid } from './PersonalSpending';
import { SpendingBanner, SpendingAmount, SpendingTag, spendingColor } from './SpendingUI';
import { ExpenseList, expenseCount, type ReceiptContext } from './SpendingRows';

const tabs = { overview: 'Overview', category: 'Categories', people: 'Who paid', mine: 'My activity' };
const categoryUrl = '?view=spending&tab=category';
interface Props {
  group: GroupDetail;
  balances: Balance[];
  expenses: Expense[];
  viewerId: string | undefined;
  pendingCount: number;
}
interface Summary {
  entries: SpendingEntry[];
  total: number;
  data: CategorySpend[];
  context: ReceiptContext;
}

export function SpendingInsights({ group, balances, expenses, viewerId, pendingCount }: Props): ReactNode {
  const [params] = useSearchParams();
  const tab = Object.keys(tabs).find((key) => params.get('tab') === key) ?? 'overview';
  const entries = useMemo(() => spendingEntries(expenses), [expenses]);
  const names = participantLabels(balances);
  const context = {
    viewerId,
    nameOf: (id: string) => (id === viewerId ? 'You' : (names.get(id) ?? 'Someone')),
  };
  const total = spendingTotal(entries);
  const summary = { entries, context, total, data: spendByCategory(expenses, null, 'involved') };
  const viewer = balances.find((b) => b.userId === viewerId);
  return (
    <div className="spending-view">
      {tab === 'overview' ? (
        <SpendingBanner
          name={group.name}
          dates={spendingDateRange(expenses) || 'Spending overview'}
          count={balances.length}
          people={balances}
        />
      ) : (
        <h1 className="sr-only">{group.name} spending</h1>
      )}
      <nav aria-label="Spending views" className="spending-nav">
        {Object.entries(tabs).map(([key, label]) => (
          <Link
            key={key}
            aria-current={tab === key ? 'page' : undefined}
            to={{ search: '?view=spending&tab=' + key }}
          >
            {label}
          </Link>
        ))}
      </nav>
      {pendingCount > 0 && (
        <p role="status" className="mb-4">
          Changes are waiting to sync. Totals include confirmed expenses and payments only.
        </p>
      )}
      {!entries.length ? (
        <div className="card">
          <h2>No expenses yet</h2>
          <p className="hint">Your spending breakdown will appear after the first expense.</p>
          <Link className="more" to={{ search: '' }}>
            Back to activity <Icon name="arrow-right" size={16} />
          </Link>
        </div>
      ) : tab === 'category' ? (
        <Categories {...summary} />
      ) : tab === 'people' ? (
        <WhoPaid entries={entries} context={context} balances={balances} total={total} />
      ) : tab === 'mine' ? (
        <MyActivity entries={entries} context={context} viewer={viewer} />
      ) : (
        <Overview {...summary} count={balances.length} />
      )}
    </div>
  );
}

function Overview({ entries, total, context, data, count }: Summary & { count: number }): ReactNode {
  const days = useMemo(() => spendingDays(entries), [entries]);
  const [offset, move] = useState(0);
  const [date, select] = useState<string | null>(null);
  const size = 3;
  const end = days.length - Math.min(offset, Math.floor((days.length - 1) / size) * size);
  const shown = days.slice(Math.max(0, end - size), end);
  const selected = shown.find((d) => d.date === date);
  const peak = days.reduce((max, d) => Math.max(max, d.cents), 1);
  const sameMonth = shown.every((d) => d.date.slice(0, 7) === shown[0]?.date.slice(0, 7));
  const page = (delta: number) => {
    move(days.length - end + delta);
    select(null);
  };
  return (
    <div className="cols">
      <section className="card">
        <div className="measure">
          Total spent <span>{expenseCount(entries.length)}</span>
        </div>
        <SpendingAmount cents={total} />
        {count > 0 && <p className="avg">{fmt(Math.round(total / count))} per person on average</p>}
        <div className="days-head">
          <b>Daily spending</b>
          {selected ? (
            <button type="button" className="clear" onClick={() => select(null)}>
              All days <Icon name="x" size={13} />
            </button>
          ) : (
            <span>
              {days.length} {days.length === 1 ? 'day' : 'days'}
            </span>
          )}
        </div>
        {days.length > size && (
          <div className="day-browser">
            <button type="button" aria-label="Earlier days" disabled={end <= size} onClick={() => page(size)}>
              <Icon name="arrow-left" size={16} />
            </button>
            <span aria-live="polite">
              {fullDay(shown[0]!.date, { month: 'short', day: 'numeric', year: 'numeric' })} –{' '}
              {fullDay(shown[shown.length - 1]!.date, { month: 'short', day: 'numeric', year: 'numeric' })}
            </span>
            <button
              type="button"
              aria-label="Later days"
              disabled={end === days.length}
              onClick={() => page(-size)}
            >
              <Icon name="arrow-right" size={16} />
            </button>
          </div>
        )}
        <div className="days">
          {shown.map((d) => (
            <button
              type="button"
              key={d.date}
              aria-label={spendingDayLabel(d.date) + ', ' + fmt(d.cents)}
              aria-pressed={selected === d}
              onClick={() => select(d === selected ? null : d.date)}
            >
              <b>{fmt(d.cents)}</b>
              <span className="bar-track">
                <span className="bar-value" style={{ height: (100 * d.cents) / peak + '%' }} />
              </span>
              <span>
                {sameMonth
                  ? fullDay(d.date, { weekday: 'short' }) + ' ' + Number(d.date.slice(-2))
                  : fullDay(d.date, { month: 'short', day: 'numeric' })}
              </span>
            </button>
          ))}
        </div>
        <Link to={{ search: categoryUrl }} className="subLink">
          <span className="legend-strip" aria-hidden="true">
            {data.map((c) => (
              <i key={c.meta.key} style={{ background: spendingColor(c.meta.key), flex: c.cents }} />
            ))}
          </span>
          Explore categories <Icon name="arrow-right" size={17} />
        </Link>
      </section>
      <ExpenseList
        key={selected?.date ?? 'all'}
        title={selected ? spendingDayLabel(selected.date) : 'Recent expenses'}
        items={selected?.entries ?? entries}
        context={context}
        summary={selected ? expenseCount(selected.entries.length) + ' · ' + fmt(selected.cents) : undefined}
      >
        <span className="count">{selected?.entries.length ?? entries.length}</span>
      </ExpenseList>
    </div>
  );
}

function Categories({ entries, context, data, total }: Summary): ReactNode {
  const [filter, set] = useState<string | null>(null);
  const picked = data.find((c) => c.meta.key === filter);
  const items = picked
    ? entries.filter((e) => categoryMeta(e.expense.category).key === picked.meta.key)
    : entries;
  return (
    <div className="cols">
      <section className="card">
        <div className="headrow">
          <h2>Where it went</h2>
          {picked ? (
            <button type="button" className="clear" onClick={() => set(null)}>
              All categories <Icon name="x" size={13} />
            </button>
          ) : (
            <span>{fmt(total)}</span>
          )}
        </div>
        <CategoryChart data={data} total={total} active={picked?.meta.key ?? null} onSelect={set} />
      </section>
      <ExpenseList
        key={picked?.meta.key ?? 'all'}
        title={picked?.meta.label ?? 'All expenses'}
        items={items}
        context={context}
        summary={expenseCount(items.length) + ' · ' + fmt(picked?.cents ?? total)}
      >
        {picked && <SpendingTag category={picked.meta.key} />}
      </ExpenseList>
    </div>
  );
}
