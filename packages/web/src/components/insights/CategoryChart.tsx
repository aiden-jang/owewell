import { formatMoney } from '@owewell/shared';
import type { CSSProperties, ReactNode } from 'react';
import type { CategorySpend } from '../../lib/activityFilters';
import { spendingColor } from './SpendingUI';

interface CategoryChartProps {
  data: CategorySpend[];
  total: number;
  active: string | null;
  onSelect: (key: string | null) => void;
}

function percent(portion: number): string {
  if (portion < 1) return '<1%';
  if (portion > 99 && portion < 100) return '>99%';
  return Math.round(portion) + '%';
}

export function CategoryChart({ data, total, active, onSelect }: CategoryChartProps): ReactNode {
  const slices = data.filter((item) => item.cents > 0);
  if (!slices.length || total <= 0) return null;

  let offset = 0;
  const segments = slices.map(({ meta, cents }) => {
    const portion = (cents / total) * 100;
    // Keep each arc inside its own interval, even when the gap exceeds a small purchase.
    const gap = slices.length === 1 ? 0 : Math.min(1.05, portion / 4);
    const start = offset + gap / 2;
    offset += portion;
    return {
      ...meta,
      start,
      length: portion - gap,
      percent: percent(portion),
      amount: formatMoney(cents),
      color: spendingColor(meta.key),
      selected: meta.key === active,
      toggle: () => onSelect(active === meta.key ? null : meta.key),
    };
  });
  const current = segments.find((item) => item.selected);
  const totalLabel = formatMoney(total);
  return (
    <div
      className="category-chart"
      data-wide={totalLabel.length > 11}
      style={{ '--price-length': totalLabel.length } as CSSProperties}
    >
      <div className="category-ring">
        <svg viewBox="0 0 200 200" role="img" aria-label="Spending by category">
          {segments.map((item) => (
            <circle
              key={item.key}
              cx="100"
              cy="100"
              r="83"
              transform="rotate(-90 100 100)"
              pathLength="100"
              fill="none"
              stroke={item.color}
              strokeWidth={item.selected ? 25 : 18}
              strokeDasharray={segments.length === 1 ? undefined : `${item.length} ${100 - item.length}`}
              strokeDashoffset={-item.start}
              opacity={current && !item.selected ? 0.54 : 1}
              onClick={item.toggle}
            >
              <title>
                {item.label} · {item.amount}
              </title>
            </circle>
          ))}
        </svg>
        <div role="status" aria-atomic="true">
          <span>{current?.label ?? 'Total spent'}</span> <b>{current?.amount ?? totalLabel}</b>{' '}
          <small>
            {current
              ? current.percent + ' of total'
              : segments.length === 1
                ? '1 category'
                : segments.length + ' categories'}
          </small>
        </div>
      </div>
      <div className="category-key">
        {segments.map((item) => (
          <button
            type="button"
            key={item.key}
            data-category={item.key}
            aria-pressed={item.selected}
            style={{ '--slice-color': item.color } as CSSProperties}
            onClick={item.toggle}
          >
            <span>{item.label}</span> <small>{item.percent}</small> <b>{item.amount}</b>
          </button>
        ))}
      </div>
    </div>
  );
}
