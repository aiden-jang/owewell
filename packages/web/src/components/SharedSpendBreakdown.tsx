import { useState, type ReactNode } from 'react';
import { categoryMeta, type SharedGroupSummary } from '@owewell/core';
import { formatMoney as fmt } from '@owewell/shared';
import { CategoryChart } from './insights/CategoryChart';
import { spendingColor } from './insights/SpendingUI';

export function SharedSpendBreakdown({
  breakdown,
  total,
}: {
  breakdown: SharedGroupSummary['breakdown'];
  total: number;
}): ReactNode {
  const [view, setView] = useState<'bars' | 'donut'>('donut');
  const [active, setActive] = useState<string | null>(null);
  const showChart = breakdown.length > 1;
  const data = breakdown
    .map(({ category, cents }) => ({ meta: categoryMeta(category), cents }))
    .sort((a, b) => b.cents - a.cents);
  return (
    <section className="shared-spend" aria-labelledby="shared-spending-title">
      <div className="headrow">
        <h2 id="shared-spending-title">Where it went</h2>
        {showChart && (
          <div className="seg" role="group" aria-label="Chart style">
            {(['bars', 'donut'] as const).map((style) => (
              <button key={style} type="button" aria-pressed={view === style} onClick={() => setView(style)}>
                {style === 'bars' ? 'Bars' : 'Donut'}
              </button>
            ))}
          </div>
        )}
      </div>
      {showChart && view === 'donut' ? (
        <CategoryChart data={data} total={total} active={active} onSelect={setActive} />
      ) : (
        <ul className="mt-3 space-y-3">
          {data.map(({ meta, cents }) => (
            <li key={meta.key}>
              <div className="shared-category">
                <span>{meta.label}</span>
                <strong className="tnum">{fmt(cents)}</strong>
              </div>
              {showChart && (
                <div className="mt-1 h-2 overflow-hidden rounded-full bg-surface2">
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${(cents / total) * 100}%`,
                      background: spendingColor(meta.key),
                    }}
                  />
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
