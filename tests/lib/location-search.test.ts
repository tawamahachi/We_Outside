import { describe, expect, it } from 'vitest';
import { photonLabel } from '@/lib/location-search';

describe('photonLabel', () => {
  it('joins housenumber, street and city', () => {
    expect(photonLabel({ housenumber: '12', street: 'Samora Machel Ave', city: 'Harare', country: 'Zimbabwe' }))
      .toBe('12 Samora Machel Ave, Harare, Zimbabwe');
  });

  it('falls back to name when there is no housenumber', () => {
    expect(photonLabel({ name: 'Samora Machel Ave', city: 'Harare' }))
      .toBe('Samora Machel Ave, Harare');
  });

  it('drops the repeated part on city-level hits', () => {
    expect(photonLabel({ name: 'Harare', city: 'Harare', country: 'Zimbabwe' }))
      .toBe('Harare, Zimbabwe');
  });

  it('is empty when there is nothing to show', () => {
    expect(photonLabel({})).toBe('');
  });
});
