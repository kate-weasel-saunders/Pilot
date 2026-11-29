import { describe, expect, it } from 'vitest';
import { asNote, isNote, pressureReason, withPressureReason } from './extra';

describe('pressure reason', () => {
  it('stores a tidied reason and keeps other extra fields', () => {
    const extra = withPressureReason({ other: 1 }, '  Quarterly   deadline ');
    expect(extra).toEqual({ other: 1, pressure_reason: 'Quarterly deadline' });
    expect(pressureReason({ extra })).toBe('Quarterly deadline');
  });
  it('removes it when blank', () => {
    expect(withPressureReason({ pressure_reason: 'x', other: 1 }, '   ')).toEqual({ other: 1 });
    expect(pressureReason({ extra: {} })).toBeNull();
    expect(pressureReason({ extra: { pressure_reason: 42 } })).toBeNull();
  });
});

describe('thoughts (notes)', () => {
  it('marks and recognises a note, keeping other extras', () => {
    const extra = asNote({ pressure_reason: 'x' });
    expect(extra).toEqual({ pressure_reason: 'x', entry: 'note' });
    expect(isNote({ extra })).toBe(true);
    expect(isNote({ extra: {} })).toBe(false);
  });
});
