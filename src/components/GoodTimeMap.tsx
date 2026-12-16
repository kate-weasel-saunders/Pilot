import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import type { MapPoint } from '../lib/goodTimeReview';
import { activityKey } from '../lib/goodTimeReview';
import { energyEffectLabel, engagementLabel } from '../lib/goodTime';

/**
 * Engagement (up) × energy from it (across) for every logged activity: the
 * Good Time Journal's two questions on one map. One series, one colour; Flow
 * is a ring around the dot (shape, not colour). Tap a dot to see its entry;
 * the screen below the map also lists everything as text.
 */

const shortDate = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString(undefined, { day: 'numeric', month: 'short', timeZone: 'UTC' });

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(320);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => e && setWidth(Math.max(240, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, width] as const;
}

export function GoodTimeMap({
  points,
  selected,
  onSelect,
  highlight,
}: {
  points: MapPoint[];
  selected: string | null;
  onSelect: (id: string | null) => void;
  /** Activity key to pick out (others fade). */
  highlight: string | null;
}) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const left = 22;
  const right = 6;
  const top = 6;
  const plotW = width - left - right;
  const plotH = Math.round(Math.min(plotW * 0.95, 330));
  const axisH = 34;
  const height = top + plotH + axisH;
  const x = (v: number) => left + ((v + 2.5) / 5) * plotW;
  const y = (v: number) => top + (1 - v / 6) * plotH; // 0..6: the corners stay free for the quadrant labels

  const key = (e: KeyboardEvent, id: string) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onSelect(selected === id ? null : id);
    }
  };

  const corner = (text: string, cx: 'start' | 'end', cy: 'top' | 'bottom') => (
    <text
      x={cx === 'start' ? left + 6 : left + plotW - 6}
      y={cy === 'top' ? top + 14 : top + plotH - 7}
      textAnchor={cx}
      className="gtj-map-corner"
    >
      {text}
    </text>
  );

  // Draw the selected point last so it sits on top.
  const ordered = [...points].sort((a, b) => Number(a.entry.id === selected) - Number(b.entry.id === selected));

  return (
    <div className="gtj-map" ref={ref}>
      <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="group" aria-label="Map of logged activities: engagement against energy from it. Each dot is one activity; ringed dots were Flow.">
        <rect x={left} y={top} width={plotW} height={plotH} rx={12} className="gtj-map-plot" />
        {/* quadrant dividers: neutral energy, middle engagement */}
        <line x1={x(0)} x2={x(0)} y1={top} y2={top + plotH} className="gtj-map-mid" />
        <line x1={left} x2={left + plotW} y1={y(3)} y2={y(3)} className="gtj-map-mid" />
        {corner('Engaging, draining', 'start', 'top')}
        {corner('Engaging, energising', 'end', 'top')}
        {corner('Less engaging, draining', 'start', 'bottom')}
        {corner('Less engaging, energising', 'end', 'bottom')}

        {/* y axis title, rotated */}
        <text transform={`translate(12 ${top + plotH / 2}) rotate(-90)`} textAnchor="middle" className="gtj-map-axis">
          Engagement →
        </text>
        {/* x axis */}
        <text x={left} y={top + plotH + 15} className="gtj-map-axis">Draining</text>
        <text x={x(0)} y={top + plotH + 15} textAnchor="middle" className="gtj-map-axis">Neutral</text>
        <text x={left + plotW} y={top + plotH + 15} textAnchor="end" className="gtj-map-axis">Energising</text>
        <text x={x(0)} y={top + plotH + 30} textAnchor="middle" className="gtj-map-axis strong">Energy from it</text>

        {ordered.map(({ entry: e, x: vx, y: vy }) => {
          const cx = x(vx);
          const cy = y(vy);
          const isSel = e.id === selected;
          const faded = highlight !== null && (!e.activity || activityKey(e.activity) !== highlight);
          const label = [e.activity ?? 'Unnamed activity', shortDate(e.date), engagementLabel(e.engagement ?? undefined), energyEffectLabel(e.energy ?? undefined), e.flow ? 'Flow' : null]
            .filter(Boolean)
            .join(', ');
          return (
            <g
              key={e.id}
              role="button"
              tabIndex={0}
              aria-label={label}
              aria-pressed={isSel}
              className={faded ? 'gtj-dot faded' : 'gtj-dot'}
              onClick={() => onSelect(isSel ? null : e.id)}
              onKeyDown={(ev) => key(ev, e.id)}
            >
              <circle cx={cx} cy={cy} r={16} fill="transparent" />
              {e.flow && <circle cx={cx} cy={cy} r={isSel ? 12 : 10} fill="none" stroke="var(--chart-gtj)" strokeWidth={1.5} />}
              <circle cx={cx} cy={cy} r={isSel ? 7.5 : 6} fill="var(--chart-gtj)" stroke={isSel ? 'var(--ink)' : 'var(--surface)'} strokeWidth={2} />
            </g>
          );
        })}
      </svg>
      <div className="gtj-map-legend" aria-hidden="true">
        <span>
          <svg width="14" height="14" viewBox="0 0 14 14"><circle cx="7" cy="7" r="5" fill="var(--chart-gtj)" /></svg> An activity you logged
        </span>
        <span>
          <svg width="22" height="22" viewBox="0 0 22 22"><circle cx="11" cy="11" r="9" fill="none" stroke="var(--chart-gtj)" strokeWidth="1.5" /><circle cx="11" cy="11" r="5" fill="var(--chart-gtj)" /></svg> Flow
        </span>
      </div>
    </div>
  );
}
