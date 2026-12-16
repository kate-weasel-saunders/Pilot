import { describe, expect, it } from 'vitest';
import type { CheckIn, Period } from '../data/types';
import { activityKey, energyLeaning, gtjEntries, journalPeriods, mapPoints, reflections, reviewScope, summariseActivities } from './goodTimeReview';

const period = (id: string, start: string, end: string | null, category: string | null = 'Good Time Journal'): Period => ({
  id, title: id, description: null, category, start_date: start, start_time: null, end_date: end, end_time: null, extra: {}, created_at: '', updated_at: '',
});

let n = 0;
const ci = (date: string, extra: Record<string, unknown>, more: Partial<CheckIn> = {}): CheckIn => ({
  id: `c${++n}`, observed_at: `${date}T10:00:00Z`, timezone: 'Europe/London', local_date: date, local_time: '10:00:00',
  mood: null, energy: null, anxiety: null, pressure: null, body_tags: [], context_tags: [], need_tags: [],
  thought: null, preceding: null, events: [], extra, created_at: '', updated_at: '', ...more,
});
const gt = (activity: string, engagement?: number, energy_effect?: number, flow?: boolean) => ({ gtj: { activity, engagement, energy_effect, flow } });

describe('reviewScope', () => {
  const ps = [period('old', '2026-10-01', '2026-10-21'), period('new', '2026-12-01', null), period('hol', '2026-11-01', '2026-11-10', 'Holiday')];
  it('defaults to the newest journal period that has started, up to today', () => {
    expect(journalPeriods(ps).map((p) => p.id)).toEqual(['new', 'old']);
    expect(reviewScope(ps, [], '2026-12-16')).toMatchObject({ period: { id: 'new' }, from: '2026-12-01', to: '2026-12-16' });
    expect(reviewScope(ps, [], '2026-12-16', 'old')).toMatchObject({ period: { id: 'old' }, from: '2026-10-01', to: '2026-10-21' });
  });
  it('ignores journal periods that have not started', () => {
    expect(reviewScope([period('soon', '2027-01-01', null)], [], '2026-12-16')).toBeNull();
  });
  it('without a journal period, spans every entry with Good Time fields', () => {
    const cs = [ci('2026-11-03', gt('Walk')), ci('2026-11-20', gt('Run')), ci('2026-11-25', {})];
    expect(reviewScope([], cs, '2026-12-16')).toMatchObject({ period: null, from: '2026-11-03', to: '2026-11-20' });
  });
});

describe('entries and activities', () => {
  const scope = { period: period('p', '2026-12-01', '2026-12-21'), from: '2026-12-01', to: '2026-12-21' };
  const cs = [
    ci('2026-12-02', gt('Tileset work', 5, 2, true), { mood: 4 }),
    ci('2026-12-03', gt('tileset  work ', 4, 1)),
    ci('2026-12-04', gt('Team stand-up', 2, -1)),
    ci('2026-12-05', gt('Team stand-up', 3, 1)),
    ci('2026-12-06', gt('Admin', 2, -2)),
    ci('2026-11-28', gt('Before the journal', 5, 2)),
    ci('2026-12-07', { entry: 'note', gtj_reflection: true }, { thought: 'Week one' }),
    ci('2026-12-08', {}),
  ];
  const entries = gtjEntries(cs, scope);

  it('keeps entries with Good Time fields inside the period', () => {
    expect(entries.map((e) => e.activity)).toEqual(['Tileset work', 'tileset work', 'Team stand-up', 'Team stand-up', 'Admin']);
    expect(entries[0]).toMatchObject({ engagement: 5, energy: 2, flow: true, mood: 4 });
    expect(reflections(cs, scope).map((c) => c.thought)).toEqual(['Week one']);
  });

  it('groups activities regardless of case and spacing, most logged first', () => {
    expect(activityKey('  Tileset   WORK ')).toBe('tileset work');
    const s = summariseActivities(entries);
    expect(s.map((a) => [a.name, a.count, a.flow])).toEqual([
      ['Team stand-up', 2, 0],
      ['tileset work', 2, 1],
      ['Admin', 1, 0],
    ]);
    expect(s[1]!.engagement).toEqual({ mean: 4.5, n: 2 });
    expect(s[1]!.energy).toEqual({ mean: 1.5, n: 2 });
  });

  it('calls an activity mixed when it went both ways', () => {
    const [standup, tiles, admin] = summariseActivities(entries);
    expect(energyLeaning(tiles!)).toBe('energising');
    expect(energyLeaning(admin!)).toBe('draining');
    expect(energyLeaning(standup!)).toBe('mixed'); // −1 and +1
  });

  it('spreads coinciding points so each stays visible', () => {
    const pts = mapPoints([...entries, { ...entries[0]!, id: 'dup' }]);
    expect(pts).toHaveLength(6);
    const same = pts.filter((p) => p.entry.engagement === 5 && p.entry.energy === 2);
    expect(same).toHaveLength(2);
    expect(same[0]!.x !== same[1]!.x || same[0]!.y !== same[1]!.y).toBe(true);
    expect(pts.find((p) => p.entry.activity === 'Admin')).toMatchObject({ x: -2, y: 2 });
  });
});
