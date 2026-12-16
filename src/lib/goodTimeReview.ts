import type { CheckIn, Period } from '../data/types';
import { periodsFor } from './periods';
import { goodTime, isGoodTimePeriod, isGoodTimeReflection, type AeiouKey } from './goodTime';
import { isNote } from './extra';

/**
 * Good Time Journal review: the logged activities for one journal period (or
 * everything logged, when there's no period), grouped by activity, with how
 * engaging and energising each tended to be.
 *
 * Wording stays descriptive ("tended to"), and every average carries its count,
 * so one-off entries aren't read as patterns.
 */

export interface GtjEntry {
  id: string;
  date: string;
  time: string; // HH:MM
  observedAt: string;
  activity: string | null;
  engagement: number | null; // 1..5
  energy: number | null; // -2..2 (energy from it)
  flow: boolean;
  aeiou: Partial<Record<AeiouKey, string>>;
  /** The check-in's own scales, when filled in. */
  mood: number | null;
  energyLevel: number | null;
}

export interface ReviewScope {
  /** The journal period, if reviewing one. */
  period: Period | null;
  from: string;
  to: string;
}

/** Good Time Journal periods, newest first. */
export function journalPeriods(periods: Period[]): Period[] {
  return periods.filter(isGoodTimePeriod).sort((a, b) => b.start_date.localeCompare(a.start_date));
}

/**
 * What to review: the chosen journal period (default: the newest that has
 * started), up to today if it's ongoing. With no journal periods, every entry
 * with Good Time fields.
 */
export function reviewScope(periods: Period[], checkIns: CheckIn[], today: string, periodId?: string | null): ReviewScope | null {
  const journals = journalPeriods(periods).filter((p) => p.start_date <= today);
  const chosen = (periodId && journals.find((p) => p.id === periodId)) || journals[0];
  if (chosen) {
    const end = chosen.end_date && chosen.end_date < today ? chosen.end_date : today;
    return { period: chosen, from: chosen.start_date, to: end };
  }
  const dates = checkIns.filter((c) => goodTime(c)).map((c) => c.local_date).sort();
  if (!dates.length) return null;
  return { period: null, from: dates[0]!, to: dates[dates.length - 1]! };
}

const inScope = (c: CheckIn, s: ReviewScope) => (s.period ? periodsFor(c, [s.period]).length > 0 : c.local_date >= s.from && c.local_date <= s.to);

/** Check-ins with Good Time fields in scope, oldest first. */
export function gtjEntries(checkIns: CheckIn[], scope: ReviewScope): GtjEntry[] {
  const out: GtjEntry[] = [];
  for (const c of checkIns) {
    if (isNote(c) || !inScope(c, scope)) continue;
    const g = goodTime(c);
    if (!g) continue;
    out.push({
      id: c.id,
      date: c.local_date,
      time: c.local_time.slice(0, 5),
      observedAt: c.observed_at,
      activity: g.activity ?? null,
      engagement: g.engagement ?? null,
      energy: g.energy_effect ?? null,
      flow: g.flow === true,
      aeiou: g.aeiou ?? {},
      mood: c.mood,
      energyLevel: c.energy,
    });
  }
  return out.sort((a, b) => a.observedAt.localeCompare(b.observedAt));
}

/** Weekly reflections in scope, newest first. */
export function reflections(checkIns: CheckIn[], scope: ReviewScope): CheckIn[] {
  return checkIns.filter((c) => isGoodTimeReflection(c) && inScope(c, scope)).sort((a, b) => b.observed_at.localeCompare(a.observed_at));
}

export interface ActivitySummary {
  key: string;
  /** Most recent spelling. */
  name: string;
  count: number;
  flow: number;
  engagement: { mean: number; n: number } | null;
  energy: { mean: number; n: number } | null;
  entries: GtjEntry[];
}

/** "Tileset work", "tileset  work " → the same activity. */
export const activityKey = (name: string) => name.trim().replace(/\s+/g, ' ').toLocaleLowerCase();

const mean = (xs: number[]) => (xs.length ? { mean: xs.reduce((a, b) => a + b, 0) / xs.length, n: xs.length } : null);

/** Entries grouped by activity name (entries without a name are left out). Most logged first. */
export function summariseActivities(entries: GtjEntry[]): ActivitySummary[] {
  const groups = new Map<string, GtjEntry[]>();
  for (const e of entries) {
    if (!e.activity) continue;
    const k = activityKey(e.activity);
    groups.set(k, [...(groups.get(k) ?? []), e]);
  }
  return [...groups.entries()]
    .map(([key, es]) => ({
      key,
      name: es[es.length - 1]!.activity!,
      count: es.length,
      flow: es.filter((e) => e.flow).length,
      engagement: mean(es.flatMap((e) => (e.engagement == null ? [] : [e.engagement]))),
      energy: mean(es.flatMap((e) => (e.energy == null ? [] : [e.energy]))),
      entries: es,
    }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

export type Leaning = 'energising' | 'draining' | 'mixed';

/**
 * How an activity tended to land on energy. "Mixed" covers near-neutral
 * averages and activities logged both ways, so a single average never hides
 * a split.
 */
export function energyLeaning(s: Pick<ActivitySummary, 'energy' | 'entries'>): Leaning | null {
  if (!s.energy) return null;
  const vals = s.entries.flatMap((e) => (e.energy == null ? [] : [e.energy]));
  const both = vals.some((v) => v > 0) && vals.some((v) => v < 0);
  if (both || Math.abs(s.energy.mean) < 0.5) return 'mixed';
  return s.energy.mean > 0 ? 'energising' : 'draining';
}

export interface MapPoint {
  entry: GtjEntry;
  /** Energy (-2..2) and engagement (1..5), nudged apart when entries coincide. */
  x: number;
  y: number;
}

/**
 * Points for the engagement × energy map. Entries on the same spot are spread
 * on a small ring (in value units) so each stays visible and tappable.
 */
export function mapPoints(entries: GtjEntry[], spread = 0.22): MapPoint[] {
  const byCell = new Map<string, GtjEntry[]>();
  for (const e of entries) {
    if (e.engagement == null || e.energy == null) continue;
    const k = `${e.energy}|${e.engagement}`;
    byCell.set(k, [...(byCell.get(k) ?? []), e]);
  }
  const out: MapPoint[] = [];
  for (const es of byCell.values()) {
    es.forEach((entry, i) => {
      if (es.length === 1) return out.push({ entry, x: entry.energy!, y: entry.engagement! });
      const a = (2 * Math.PI * i) / es.length - Math.PI / 2;
      const r = spread * Math.min(1, 0.6 + es.length / 10);
      out.push({ entry, x: entry.energy! + r * Math.cos(a), y: entry.engagement! - r * Math.sin(a) });
    });
  }
  return out;
}
