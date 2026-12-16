import { describe, expect, it } from 'vitest';
import type { Period } from '../data/types';
import {
  asGoodTimeReflection, energyEffectLabel, engagementLabel, goodTime, goodTimeActiveAt, indexToEffect, effectToIndex,
  isGoodTimePeriod, isGoodTimeReflection, normaliseGoodTime, withGoodTime,
} from './goodTime';

const period = (p: Partial<Period>): Period => ({
  id: 'p', title: 'Something', description: null, category: null,
  start_date: '2026-12-16', start_time: null, end_date: '2027-01-05', end_time: null,
  extra: {}, created_at: '', updated_at: '', ...p,
});

describe('Good Time fields', () => {
  it('stores tidied values and keeps other extras', () => {
    const extra = withGoodTime({ pressure_reason: 'x' }, {
      activity: '  Tileset   work ', engagement: 5, flow: true, energy_effect: 2, aeiou: { environment: ' Desk by the window ', objects: '  ' },
    });
    expect(extra).toEqual({
      pressure_reason: 'x',
      gtj: { activity: 'Tileset work', engagement: 5, flow: true, energy_effect: 2, aeiou: { environment: 'Desk by the window' } },
    });
    expect(goodTime({ extra })?.activity).toBe('Tileset work');
  });

  it('removes them when empty and ignores bad values', () => {
    expect(withGoodTime({ gtj: { activity: 'x' }, other: 1 }, { activity: '  ', flow: false, aeiou: {} })).toEqual({ other: 1 });
    expect(normaliseGoodTime({ engagement: 7, energy_effect: 3 })).toBeNull();
    expect(normaliseGoodTime({ energy_effect: 0 })).toEqual({ energy_effect: 0 });
    expect(goodTime({ extra: { gtj: 'nonsense' } })).toBeNull();
    expect(goodTime({ extra: {} })).toBeNull();
  });

  it('labels the scales', () => {
    expect(engagementLabel(1)).toBe('Bored');
    expect(engagementLabel(undefined)).toBeNull();
    expect(energyEffectLabel(-2)).toBe('Very draining');
    expect(energyEffectLabel(0)).toBe('Neutral');
    expect(energyEffectLabel(2)).toBe('Very energising');
    expect(indexToEffect(effectToIndex(-1))).toBe(-1);
  });
});

describe('Good Time Journal periods', () => {
  it('recognises the category or a title that names it', () => {
    expect(isGoodTimePeriod(period({ category: 'Good Time Journal' }))).toBe(true);
    expect(isGoodTimePeriod(period({ title: 'My good time journal' }))).toBe(true);
    expect(isGoodTimePeriod(period({ title: 'Holiday', category: 'Holiday' }))).toBe(false);
  });

  it('is active only inside the period', () => {
    const ps = [period({ category: 'Good Time Journal' }), period({ id: 'h', title: 'Holiday', start_date: '2027-02-01', end_date: null })];
    expect(goodTimeActiveAt('2026-12-20', '09:30:00', ps)).toBe(true);
    expect(goodTimeActiveAt('2026-12-15', '23:00:00', ps)).toBe(false);
    expect(goodTimeActiveAt('2027-02-03', '10:00', ps)).toBe(false);
  });
});

describe('weekly reflections', () => {
  it('marks and recognises a reflection, keeping other extras', () => {
    const extra = asGoodTimeReflection({ entry: 'note' });
    expect(extra).toEqual({ entry: 'note', gtj_reflection: true });
    expect(isGoodTimeReflection({ extra })).toBe(true);
    expect(isGoodTimeReflection({ extra: { entry: 'note' } })).toBe(false);
  });
});
