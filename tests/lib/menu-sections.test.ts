import { describe, expect, it, vi } from 'vitest';

// Same stubs as combos.test.ts: lib/restaurants loads Supabase + AsyncStorage
// at module scope, neither of which resolves under the node test environment.
vi.mock('@react-native-async-storage/async-storage', () => ({
  default: { getItem: vi.fn(), setItem: vi.fn(), removeItem: vi.fn() },
}));
vi.mock('../../lib/supabase', () => ({ supabase: {} }));

import { groupMenuBySection } from '../../lib/restaurants';

const item = (name: string, category_id: string) => ({
  name, category_id, price: 5, description: null, item_type: null,
});

describe('groupMenuBySection', () => {
  it('emits items in category order and keeps unfiled items last', () => {
    const menu = groupMenuBySection(
      [{ id: 'a', name: 'Starters' }, { id: 'b', name: 'Mains' }],
      [item('Steak', 'b'), item('Mystery', 'zz'), item('Soup', 'a'), item('Ribs', 'b')],
    );

    expect(menu.map((m) => [m.category, m.name])).toEqual([
      ['Starters', 'Soup'],
      ['Mains', 'Steak'],
      ['Mains', 'Ribs'],
      ['Other', 'Mystery'],
    ]);
  });

  it('defaults price/description/type', () => {
    const [only] = groupMenuBySection(
      [{ id: 'a', name: 'Drinks' }],
      [{ name: 'Water', category_id: 'a', price: null, description: null, item_type: null }],
    );
    expect(only).toMatchObject({ price: 0, description: '', type: 'main' });
  });
});
