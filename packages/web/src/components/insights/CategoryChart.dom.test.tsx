import { categoryMeta, EXPENSE_CATEGORIES } from '@owewell/core';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState, type ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { CategoryChart } from './CategoryChart';

const data = [
  { meta: categoryMeta('food'), cents: 7500 },
  { meta: categoryMeta('lodging'), cents: 1500 },
];

function ControlledChart({ initial }: { initial?: string }): ReactNode {
  const [active, setActive] = useState<string | null>(initial ?? null);
  return <CategoryChart data={data} total={9000} active={active} onSelect={setActive} />;
}

describe('Category chart', () => {
  it('handles a disappearing selection, one complete circle and an empty summary', () => {
    const props = { active: 'lodging', onSelect: vi.fn() };
    const { rerender, container } = render(<CategoryChart {...props} data={data} total={9000} />);
    rerender(<CategoryChart {...props} data={data.slice(0, 1)} total={7500} />);
    expect(screen.getByRole('status')).toHaveTextContent('Total spent $75.00 1 category');
    expect(screen.getByRole('img').querySelector('circle')).not.toHaveAttribute('stroke-dasharray');
    expect(screen.getByRole('button')).toHaveAttribute('aria-pressed', 'false');
    rerender(<CategoryChart {...props} data={[]} total={0} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('keeps the keyboard legend, selected slice and announced values in sync', async () => {
    const user = userEvent.setup();
    render(<ControlledChart />);
    const status = screen.getByRole('status');
    expect(status).toHaveTextContent('Total spent $90.00 2 categories');
    const food = screen.getByRole('button', { name: 'Food & Drink 83% $75.00' });
    await user.tab();
    expect(food).toHaveFocus();
    await user.keyboard('{Enter}');
    expect(food).toHaveAttribute('aria-pressed', 'true');
    expect(status).toHaveTextContent('Food & Drink $75.00 83% of total');

    await user.keyboard(' ');
    expect(food).toHaveFocus();
    expect(food).toHaveAttribute('aria-pressed', 'false');
    expect(status).toHaveTextContent('Total spent');
  });

  it('switches the selected category from the chart itself and deselects on a second click', () => {
    render(<ControlledChart initial="food" />);
    const lodging = screen.getByRole('img', { name: 'Spending by category' }).querySelectorAll('circle')[1]!;
    fireEvent.click(lodging);
    const status = screen.getByRole('status');
    expect(screen.getByRole('button', { name: /Food & Drink/ })).toHaveAttribute('aria-pressed', 'false');
    expect(status).toHaveTextContent('Lodging $15.00 17% of total');
    expect(screen.getByRole('button', { pressed: true })).toHaveAccessibleName('Lodging 17% $15.00');
    fireEvent.click(lodging);
    expect(status).toHaveTextContent('Total spent');
  });

  it('keeps sub-percent categories selectable and never produces negative arc lengths', async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    const all = EXPENSE_CATEGORIES.map((meta, i) => ({ meta, cents: i === 0 ? 100_000_000 : 1 }));
    render(<CategoryChart data={all} total={100_000_007} active="other" onSelect={onSelect} />);
    expect(screen.getAllByRole('button')).toHaveLength(all.length);
    const arcs = screen.getByRole('img').querySelectorAll('circle');
    for (const circle of arcs) {
      const lengths = circle.getAttribute('stroke-dasharray')!.split(' ').map(Number);
      expect(lengths.every((value) => value > 0)).toBe(true);
    }
    expect(screen.getByRole('status')).toHaveTextContent('Other $0.01 <1% of total');
    expect(screen.getByRole('button', { name: /Food & Drink/ })).toHaveTextContent('>99% $1,000,000.00');
    await user.click(screen.getByRole('button', { pressed: true }));
    expect(onSelect).toHaveBeenCalledWith(null);
  });
});
