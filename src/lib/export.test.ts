import { describe, expect, it } from 'vitest';
import type { CheckIn } from '../data/types';
import { buildCheckInsCsv, buildJsonExport, csvCell } from './export';

const c: CheckIn = {
  id: '1', observed_at: '2026-12-01T09:30:00.000Z', timezone: 'Europe/London', local_date: '2026-12-01', local_time: '09:30:00',
  mood: 2, energy: 1, anxiety: 4, pressure: null, body_tags: ['Heavy', 'Foggy'], context_tags: ['Work'], need_tags: [],
  thought: 'He said "fine", but\nit wasn’t', preceding: null, events: [], extra: {}, created_at: 'x', updated_at: 'y',
};

describe('csv', () => {
  it('escapes quotes, commas and newlines', () => {
    expect(csvCell('a,b')).toBe('"a,b"');
    expect(csvCell('say "hi"')).toBe('"say ""hi"""');
    expect(csvCell(null)).toBe('');
    expect(csvCell(['a', 'b'])).toBe('a; b');
  });
  it('neutralises spreadsheet formulas', () => {
    expect(csvCell('=SUM(A1)')).toBe("'=SUM(A1)");
  });
  it('includes derived columns', () => {
    const csv = buildCheckInsCsv([c], []);
    const [header, row] = csv.split('\r\n');
    expect(header).toContain('weekday,part_of_day');
    expect(header).toMatch(/^id,entry,observed_at/);
    expect(row).toContain(',check_in,');
    expect(buildCheckInsCsv([{ ...c, extra: { entry: 'note' } }], []).split('\r\n')[1]).toContain(',thought,');
    expect(header).toContain('pressure,pressure_reason,body_tags');
    expect(row).toContain('Tuesday,morning,2,1,4,,,Heavy; Foggy,Work,');
    expect(csv).toContain('"He said ""fine"", but\nit wasn’t"');
  });
});

describe('Good Time Journal in exports', () => {
  it('adds Good Time columns and marks weekly reflections', () => {
    const gt: CheckIn = { ...c, extra: { gtj: { activity: 'Tileset', engagement: 5, flow: true, energy_effect: 2, aeiou: { users: 'Just me' } } } };
    const [header, row] = buildCheckInsCsv([gt], []).split('\r\n');
    expect(header).toContain('preceding,gtj_activity,gtj_engagement,gtj_engagement_label,gtj_flow,gtj_energy_effect,gtj_energy_effect_label,gtj_activities,gtj_environment,gtj_interactions,gtj_objects,gtj_users,events');
    expect(row).toContain(',Tileset,5,Absorbed,yes,2,Very energising,,,,,Just me,');
    const reflection = { ...c, extra: { entry: 'note', gtj_reflection: true } };
    expect(buildCheckInsCsv([reflection], []).split('\r\n')[1]).toContain(',gtj_reflection,');
  });
});

describe('events in exports', () => {
  it('describes attached events in the CSV', () => {
    const withEvents: CheckIn = {
      ...c,
      events: [{ key: 'k', series_key: 's', title: 'Dentist', kind: 'Appointment', all_day: false, starts_at: '2026-12-01T10:00:00Z',
        ends_at: '2026-12-01T10:30:00Z', start_date: null, end_date: null, relation: 'upcoming', offset_min: 30 }],
    };
    expect(buildCheckInsCsv([withEvents], [])).toContain('Dentist [Appointment] (upcoming, 30 min)');
  });
  it('never exports calendar links', () => {
    const out = buildJsonExport({ check_ins: [], periods: [], tags: [], calendar_sources: [{ id: '1', name: 'Home', default_kind: null, enabled: true,
      last_refreshed_at: null, last_error: null, created_at: '', updated_at: '', ...({ feed_url: 'https://secret' } as object) }] });
    expect(out).not.toContain('secret');
    expect(JSON.parse(out).calendar_sources[0].name).toBe('Home');
  });
});

describe('json', () => {
  it('is versioned and round-trips', () => {
    const out = JSON.parse(buildJsonExport({ check_ins: [c], periods: [], tags: [] }, new Date('2026-12-02T00:00:00Z')));
    expect(out.format).toBe('pilot-export');
    expect(out.version).toBe(1);
    expect(out.check_ins[0]).toEqual(c);
  });
});
