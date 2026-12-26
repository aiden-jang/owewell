import { EXPENSE_CATEGORY_KEYS } from '@owewell/core';
import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { CategoryDot, CategoryGlyph } from './CategoryMark';
import { SpendingTag } from './insights/SpendingUI';

describe('CategoryGlyph', () => {
  it('uses a distinct line drawing for each category and matches the spending view', () => {
    const paths = new Set<string>();
    for (const key of EXPENSE_CATEGORY_KEYS) {
      const { container } = render(
        <>
          <CategoryGlyph categoryKey={key} />
          <SpendingTag category={key} />
        </>,
      );
      const [glyph, tag] = container.querySelectorAll('svg path');
      const shape = glyph?.getAttribute('d') ?? '';
      expect(shape).toBeTruthy();
      expect(tag).toHaveAttribute('d', shape);
      expect(container.firstElementChild).toHaveAttribute('style', expect.stringContaining(`--p-cat-${key}`));
      expect(container.textContent).toBe('');
      paths.add(shape);
    }
    expect(paths.size).toBe(EXPENSE_CATEGORY_KEYS.length);
  });

  it('uses the Other drawing for a legacy category', () => {
    const { container, rerender } = render(<CategoryGlyph categoryKey="other" />);
    const other = container.querySelector('svg path')!.getAttribute('d');
    rerender(<CategoryGlyph categoryKey="crypto" />);
    expect(container.querySelector('svg path')).toHaveAttribute('d', other);
    expect(container.firstElementChild).toHaveAttribute('style', expect.stringContaining('--p-cat-other'));
  });

  it('says nothing to a screen reader', () => {
    const { container } = render(<CategoryGlyph categoryKey="food" />);
    expect(container.firstElementChild).toHaveAttribute('aria-hidden');
  });
});

describe('CategoryDot', () => {
  /*
   * The chart hue, not a colour of its own. A bar, a slice and this dot read from one variable, so
   * a category cannot come out one colour in the donut and another in the list beside it.
   */
  it('takes the hue the charts give that category', () => {
    const { container } = render(<CategoryDot categoryKey="transport" />);
    expect(container.firstElementChild).toHaveAttribute(
      'style',
      expect.stringContaining('--p-cat-transport'),
    );
  });

  it('falls back to a neutral rather than to nothing', () => {
    const { container } = render(<CategoryDot categoryKey="crypto" />);
    expect(container.firstElementChild!.getAttribute('style')).toContain('--p-faint');
  });

  it('says nothing to a screen reader', () => {
    const { container } = render(<CategoryDot categoryKey="food" />);
    expect(container.firstElementChild).toHaveAttribute('aria-hidden');
  });
});
