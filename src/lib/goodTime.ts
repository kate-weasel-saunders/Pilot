import type { CheckIn, Period } from '../data/types';
import { periodsFor } from './periods';

/**
 * Good Time Journal (from "Designing Your Life", Burnett & Evans).
 *
 * The book's activity log asks, for each activity: what it was, how engaged
 * you were (low → high, with a box for flow) and whether it drained or gave
 * energy (negative → 0 → positive). Its reflection tool, AEIOU, zooms in on
 * Activities, Environments, Interactions, Objects and Users. Once a week you
 * reflect on what engaged and energised you, and what didn't.
 *
 * Everything is optional and kept in `check_ins.extra.gtj` (no migration), read
 * and written only through these helpers.
 */

export const GTJ_CATEGORY = 'Good Time Journal';

/** 1..5, low to high. */
export const ENGAGEMENT = { label: 'Engagement', levels: ['Bored', 'Low', 'Some', 'Engaged', 'Absorbed'] as [string, string, string, string, string] };

/** −2..+2 stored; shown as 5 steps from draining to energising. */
export const ENERGY_EFFECT = {
  label: 'Energy from it',
  levels: ['Very draining', 'Draining', 'Neutral', 'Energising', 'Very energising'] as [string, string, string, string, string],
};

export type AeiouKey = 'activities' | 'environment' | 'interactions' | 'objects' | 'users';

export const AEIOU: { key: AeiouKey; label: string; prompt: string }[] = [
  { key: 'activities', label: 'Activities', prompt: 'What were you actually doing? Structured or unstructured? Leading, or taking part?' },
  { key: 'environment', label: 'Environment', prompt: 'Where were you, and how did the place make you feel?' },
  { key: 'interactions', label: 'Interactions', prompt: 'With people or with machines? New or familiar? Formal or informal?' },
  { key: 'objects', label: 'Objects', prompt: 'What objects or devices were you using, and did they help you feel engaged?' },
  { key: 'users', label: 'Users', prompt: 'Who else was there, and did they make it better or worse?' },
];

export interface GoodTime {
  activity?: string;
  engagement?: number; // 1..5
  flow?: boolean;
  energy_effect?: number; // -2..2
  aeiou?: Partial<Record<AeiouKey, string>>;
}

const MAX_ACTIVITY = 200;
const MAX_AEIOU = 1000;

const clean = (s: unknown, max: number) => (typeof s === 'string' ? s.replace(/\s+/g, ' ').trim().slice(0, max) : '');
const intIn = (v: unknown, lo: number, hi: number) => (typeof v === 'number' && Number.isInteger(v) && v >= lo && v <= hi ? v : undefined);

/** Tidy a GoodTime value: drop blanks and out-of-range numbers. Returns null if nothing is left. */
export function normaliseGoodTime(g: GoodTime | null | undefined): GoodTime | null {
  if (!g || typeof g !== 'object') return null;
  const out: GoodTime = {};
  const activity = clean(g.activity, MAX_ACTIVITY);
  if (activity) out.activity = activity;
  const engagement = intIn(g.engagement, 1, 5);
  if (engagement !== undefined) out.engagement = engagement;
  if (g.flow === true) out.flow = true;
  const effect = intIn(g.energy_effect, -2, 2);
  if (effect !== undefined) out.energy_effect = effect;
  const aeiou: Partial<Record<AeiouKey, string>> = {};
  for (const { key } of AEIOU) {
    const v = typeof g.aeiou?.[key] === 'string' ? (g.aeiou[key] as string).trim().slice(0, MAX_AEIOU) : '';
    if (v) aeiou[key] = v;
  }
  if (Object.keys(aeiou).length) out.aeiou = aeiou;
  return Object.keys(out).length ? out : null;
}

export function goodTime(c: Pick<CheckIn, 'extra'>): GoodTime | null {
  return normaliseGoodTime(c.extra?.gtj as GoodTime | undefined);
}

/** Return `extra` with the Good Time fields set (or removed when empty). */
export function withGoodTime(extra: Record<string, unknown>, g: GoodTime | null | undefined): Record<string, unknown> {
  const next = { ...extra };
  const v = normaliseGoodTime(g);
  if (v) next.gtj = v;
  else delete next.gtj;
  return next;
}

/** Score (−2..2) → index (0..4) into ENERGY_EFFECT.levels, and back. */
export const effectToIndex = (e: number) => e + 2;
export const indexToEffect = (i: number) => i - 2;

export function engagementLabel(v: number | undefined): string | null {
  return v ? ENGAGEMENT.levels[v - 1] ?? null : null;
}
export function energyEffectLabel(v: number | undefined): string | null {
  return v === undefined ? null : ENERGY_EFFECT.levels[effectToIndex(v)] ?? null;
}

/** A Good Time Journal period: its category, or a title that names it. */
export function isGoodTimePeriod(p: Pick<Period, 'category' | 'title'>): boolean {
  return p.category === GTJ_CATEGORY || /good\s*time\s*journal/i.test(p.title);
}

/** True when a Good Time Journal period covers this wall-clock moment. */
export function goodTimeActiveAt(localDate: string, localTime: string, periods: Period[]): boolean {
  return periodsFor({ local_date: localDate, local_time: localTime }, periods).some(isGoodTimePeriod);
}

/* Weekly reflection: a note marked `extra.gtj_reflection = true`. */

export const REFLECTION_PROMPTS = [
  'Which activities engaged and energised you this week?',
  'Which ones didn’t, or drained you?',
  'Any surprises?',
  'Zoom in: what exactly about them made the difference? (AEIOU can help.)',
];

export function isGoodTimeReflection(c: Pick<CheckIn, 'extra'>): boolean {
  return c.extra?.gtj_reflection === true;
}

export function asGoodTimeReflection(extra: Record<string, unknown>): Record<string, unknown> {
  return { ...extra, gtj_reflection: true };
}
