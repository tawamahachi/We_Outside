import { describe, it, expect } from 'vitest';
import { parsePrice } from '../../lib/parse-price';

describe('parsePrice', () => {
  it('plain numbers', () => {
    expect(parsePrice('5')).toBe(5);
    expect(parsePrice('5.50')).toBe(5.5);
  });

  it('currency symbols and text', () => {
    expect(parsePrice('$5.00')).toBe(5);
    expect(parsePrice('USD 12.50')).toBe(12.5);
    expect(parsePrice('R150')).toBe(150);
  });

  it('comma as decimal separator', () => {
    expect(parsePrice('5,50')).toBe(5.5);
    expect(parsePrice('$7,5')).toBe(7.5);
  });

  it('comma as thousands separator', () => {
    expect(parsePrice('1,200')).toBe(1200);
    expect(parsePrice('1,200.50')).toBe(1200.5);
  });

  it('empty or unparseable → null', () => {
    expect(parsePrice('')).toBeNull();
    expect(parsePrice('market price')).toBeNull();
    expect(parsePrice('TBD')).toBeNull();
  });
});
