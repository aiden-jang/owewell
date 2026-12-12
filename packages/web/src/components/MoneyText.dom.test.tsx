import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { MoneyText } from './MoneyText';

describe('MoneyText', () => {
  it('preserves the complete currency string and sign when styling cents separately', () => {
    const { container } = render(<MoneyText cents={-1234567} compactFraction />);
    expect(container.textContent).toBe('-$12,345.67');
    expect(container.querySelector('.money-fraction')?.textContent).toBe('.67');
  });

  it('renders the latest net amount synchronously for live split results', () => {
    const { container, rerender } = render(<MoneyText cents={3200} compactFraction duration={0} />);
    expect(container.textContent).toBe('$32.00');
    rerender(<MoneyText cents={1} compactFraction duration={0} />);
    expect(container.textContent).toBe('$0.01');
    rerender(<MoneyText cents={0} duration={0} />);
    expect(container.textContent).toBe('$0.00');
    expect(container.querySelector('.money-fraction')).toBeNull();
  });
});
