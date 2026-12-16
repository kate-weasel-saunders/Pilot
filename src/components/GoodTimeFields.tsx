import type { Score } from '../data/types';
import { AEIOU, effectToIndex, ENERGY_EFFECT, ENGAGEMENT, indexToEffect, type AeiouKey, type GoodTime } from '../lib/goodTime';
import { ScaleInput } from './ScaleInput';

/** The little marker on Good Time Journal fields. */
export function GtjBadge() {
  return (
    <span className="gtj-badge" title="Good Time Journal">
      GTJ
    </span>
  );
}

/**
 * Good Time Journal fields for a check-in: the book's activity log (activity,
 * engagement with a flow box, energy from it) plus the optional AEIOU zoom-in.
 * Open by default while a Good Time Journal period is running.
 */
export function GoodTimeFields({ value, onChange, open }: { value: GoodTime; onChange: (v: GoodTime) => void; open: boolean }) {
  const set = <K extends keyof GoodTime>(k: K, v: GoodTime[K]) => onChange({ ...value, [k]: v });
  const setAeiou = (k: AeiouKey, v: string) => onChange({ ...value, aeiou: { ...value.aeiou, [k]: v } });
  const hasAeiou = Object.values(value.aeiou ?? {}).some((v) => v && v.trim() !== '');

  return (
    <details className="more section gtj" open={open}>
      <summary>
        Good Time Journal <GtjBadge />
      </summary>

      <div className="gtj-body">
        <p className="faint gtj-hint">About the activity you’ve just done: how absorbed you were, and whether it gave or took energy.</p>

        <label className="field">
          <span className="section-title">Activity</span>
          <input
            value={value.activity ?? ''}
            maxLength={200}
            placeholder="e.g. Tileset work, team stand-up, walk with Lucy"
            enterKeyHint="done"
            onChange={(e) => set('activity', e.target.value)}
          />
        </label>

        <ScaleInput
          measure={ENGAGEMENT}
          value={(value.engagement ?? null) as Score | null}
          onChange={(v) => set('engagement', v ?? undefined)}
        />
        <label className="gtj-flow">
          <input type="checkbox" checked={value.flow === true} onChange={(e) => set('flow', e.target.checked || undefined)} />
          <span>
            Flow <span className="faint">· lost track of time, fully absorbed</span>
          </span>
        </label>

        <ScaleInput
          measure={ENERGY_EFFECT}
          twoEnded
          value={value.energy_effect === undefined ? null : ((effectToIndex(value.energy_effect) + 1) as Score)}
          onChange={(v) => set('energy_effect', v == null ? undefined : indexToEffect(v - 1))}
        />

        <details className="more gtj-aeiou" open={hasAeiou}>
          <summary>Zoom in (AEIOU)</summary>
          {AEIOU.map((a) => (
            <label className="field thought-field" key={a.key}>
              <span className="section-title">{a.label}</span>
              <textarea
                value={value.aeiou?.[a.key] ?? ''}
                rows={2}
                maxLength={1000}
                placeholder={a.prompt}
                onChange={(e) => setAeiou(a.key, e.target.value)}
              />
            </label>
          ))}
        </details>
      </div>
    </details>
  );
}
