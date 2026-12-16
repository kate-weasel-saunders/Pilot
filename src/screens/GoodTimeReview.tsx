import { useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { useCheckIns, usePeriods } from '../data/hooks';
import { describeSpan } from '../lib/periods';
import { addDays, deviceTimeZone, formatDayHeading, todayLocal } from '../lib/time';
import { AEIOU, energyEffectLabel, engagementLabel } from '../lib/goodTime';
import {
  energyLeaning,
  gtjEntries,
  journalPeriods,
  mapPoints,
  reflections,
  reviewScope,
  summariseActivities,
  type ActivitySummary,
  type GtjEntry,
  type Leaning,
} from '../lib/goodTimeReview';
import { daysIn, measureSeries, segments } from '../lib/trends';
import { MEASURES } from '../lib/vocabulary';
import { GoodTimeMap } from '../components/GoodTimeMap';
import { TrendChart } from '../components/TrendChart';

/**
 * Good Time Journal review: what engaged and energised you over a journal
 * period, as a map, by activity, alongside your check-ins, with your AEIOU
 * notes and weekly reflections. Descriptive only: counts are always shown and
 * one or two entries are called a hint, not a pattern.
 */

const LEANINGS: { id: Leaning | 'unrated'; title: string }[] = [
  { id: 'energising', title: 'Tended to energise you' },
  { id: 'draining', title: 'Tended to drain you' },
  { id: 'mixed', title: 'Mixed, or about neutral' },
  { id: 'unrated', title: 'No energy rating yet' },
];

const shortDate = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
const fmtSpanDate = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString(undefined, { day: 'numeric', month: 'short', timeZone: 'UTC' });
const times = (n: number) => (n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`);

export function GoodTimeReview() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const checkIns = useCheckIns();
  const periods = usePeriods();
  const today = todayLocal(deviceTimeZone());
  const [selected, setSelected] = useState<string | null>(null);
  const [highlight, setHighlight] = useState<string | null>(null);
  const [trendDay, setTrendDay] = useState<string | null>(null);

  const scope = useMemo(() => reviewScope(periods, checkIns ?? [], today, params.get('period')), [periods, checkIns, today, params]);
  const journals = journalPeriods(periods).filter((p) => p.start_date <= today);

  const data = useMemo(() => {
    if (!scope || !checkIns) return null;
    const entries = gtjEntries(checkIns, scope);
    return {
      entries,
      activities: summariseActivities(entries),
      points: mapPoints(entries),
      reflections: reflections(checkIns, scope),
      days: daysIn({ from: scope.from, to: scope.to }),
      measures: MEASURES.filter((m) => m.key === 'mood' || m.key === 'energy').map((m) => ({ m, s: measureSeries(checkIns, m.key, { from: scope.from, to: scope.to }) })),
    };
  }, [scope, checkIns]);

  if (checkIns === undefined) return null;

  const choose = (id: string) => {
    setSelected(null);
    setHighlight(null);
    setParams({ period: id }, { replace: true });
  };
  const ongoing = Boolean(scope?.period && (!scope.period.end_date || scope.period.end_date >= today));
  const sel = data?.entries.find((e) => e.id === selected) ?? null;

  return (
    <main className="page gtj-review">
      <div className="page-head">
        <h1 className="date-title">Good Time Journal review</h1>
        <span className="spacer" />
        <button type="button" className="button quiet" onClick={() => navigate(-1)}>Done</button>
      </div>

      {journals.length > 1 && (
        <div className="chip-list gtj-review-periods" role="radiogroup" aria-label="Journal">
          {journals.map((p) => (
            <button key={p.id} type="button" role="radio" className="chip" aria-checked={scope?.period?.id === p.id} aria-pressed={scope?.period?.id === p.id} onClick={() => choose(p.id)}>
              {p.title}
            </button>
          ))}
        </div>
      )}

      {!scope || !data ? (
        <p className="empty">
          Nothing to review yet. Add a period with the “Good Time Journal” category, then fill in the Good Time Journal section when you check in.
        </p>
      ) : (
        <>
          <p className="muted gtj-review-span">
            {scope.period ? describeSpan(scope.period, fmtSpanDate) : `${fmtSpanDate(scope.from)} – ${fmtSpanDate(scope.to)}`}
          </p>
          <p className="gtj-review-counts">
            {data.entries.length === 1 ? '1 activity logged' : `${data.entries.length} activities logged`}
            {data.entries.some((e) => e.flow) && ` · Flow ${times(data.entries.filter((e) => e.flow).length)}`}
            {data.reflections.length > 0 && ` · ${data.reflections.length === 1 ? '1 reflection' : `${data.reflections.length} reflections`}`}
          </p>

          {data.entries.length === 0 ? (
            <p className="empty">Nothing logged in this journal yet. Fill in the Good Time Journal section when you check in, and it will appear here.</p>
          ) : (
            <>
              <section className="section">
                <h2 className="section-title">Engagement and energy</h2>
                <div className="trend-card gtj-map-card">
                  <GoodTimeMap points={data.points} selected={selected} onSelect={setSelected} highlight={highlight} />
                  {sel ? (
                    <EntryDetail e={sel} onClose={() => setSelected(null)} />
                  ) : (
                    <p className="faint small">Tap a dot to see that entry.</p>
                  )}
                  {data.points.length < data.entries.length && (
                    <p className="faint small">
                      {data.entries.length - data.points.length === 1 ? '1 entry isn’t' : `${data.entries.length - data.points.length} entries aren’t`} on the map: it needs both an engagement and an energy rating.
                    </p>
                  )}
                </div>
              </section>

              <section className="section" aria-labelledby="gtj-activities">
                <h2 className="section-title" id="gtj-activities">By activity</h2>
                <p className="faint small gtj-review-note">From what you logged; ratings are averages across the times you logged it. Something logged once or twice is a hint, not yet a pattern. Tap an activity to pick it out on the map.</p>
                <ActivityGroups activities={data.activities} highlight={highlight} onHighlight={setHighlight} />
                {data.entries.some((e) => !e.activity) && (
                  <p className="faint small">{data.entries.filter((e) => !e.activity).length} without an activity name aren’t listed here.</p>
                )}
              </section>

              <section className="section">
                <h2 className="section-title">Your check-ins over the same days</h2>
                <div className="trend-card">
                  {data.measures.map(({ m, s }) => (
                    <TrendChart
                      key={m.key}
                      title={m.key === 'mood' ? 'Mood' : 'Energy'}
                      days={data.days}
                      yMin={1}
                      yMax={5}
                      yTicks={[
                        { value: 5, label: m.levels[4] },
                        { value: 3, label: '' },
                        { value: 1, label: m.levels[0] },
                      ]}
                      color="var(--chart-measure)"
                      line={segments(s.daily)}
                      dots={s.points}
                      bands={[]}
                      selected={trendDay}
                      onSelect={setTrendDay}
                      height={88}
                    />
                  ))}
                  {trendDay && <TrendDayLine date={trendDay} entries={data.entries} today={today} />}
                </div>
              </section>

              <AeiouNotes entries={data.entries} />
            </>
          )}

          <section className="section">
            <h2 className="section-title">Weekly reflections</h2>
            {data.reflections.length === 0 && <p className="faint small">None yet.</p>}
            <ul className="plain-list gtj-reflections">
              {data.reflections.map((r) => (
                <li key={r.id}>
                  <div className="faint small">{formatDayHeading(r.local_date, today)}</div>
                  <p className="reflective">{r.thought}</p>
                  <Link className="inherit-link small" to={`/note/${r.id}`}>Edit</Link>
                </li>
              ))}
            </ul>
            {ongoing && (
              <Link className="button wide" to="/note?kind=gtj-reflection">
                Write this week’s reflection
              </Link>
            )}
          </section>
        </>
      )}
    </main>
  );
}

function EntryDetail({ e, onClose }: { e: GtjEntry; onClose: () => void }) {
  const aeiou = AEIOU.filter((a) => e.aeiou[a.key]);
  return (
    <section className="gtj-entry" aria-live="polite" aria-label="Selected entry">
      <div className="gtj-entry-head">
        <h3>{e.activity ?? 'Unnamed activity'}</h3>
        <button type="button" className="button quiet small" onClick={onClose} aria-label="Close entry">✕</button>
      </div>
      <p className="faint small">
        {shortDate(e.date)}, {e.time}
      </p>
      <p className="gtj-entry-values">
        {[engagementLabel(e.engagement ?? undefined), e.flow ? 'Flow' : null, energyEffectLabel(e.energy ?? undefined)].filter(Boolean).join(' · ')}
      </p>
      {aeiou.length > 0 && (
        <ul className="plain-list gtj-aeiou-list">
          {aeiou.map((a) => (
            <li key={a.key}>
              <span className="faint">{a.label}:</span> <span className="reflective">{e.aeiou[a.key]}</span>
            </li>
          ))}
        </ul>
      )}
      <Link className="inherit-link small" to={`/history?from=${e.date}&to=${e.date}`}>See this day in History →</Link>
    </section>
  );
}

function ActivityGroups({ activities, highlight, onHighlight }: { activities: ActivitySummary[]; highlight: string | null; onHighlight: (k: string | null) => void }) {
  return (
    <>
      {LEANINGS.map((g) => {
        const items = activities.filter((a) => (energyLeaning(a) ?? 'unrated') === g.id);
        if (!items.length) return null;
        return (
          <div key={g.id} className="gtj-group">
            <h3 className="gtj-group-title">{g.title}</h3>
            <ul className="plain-list">
              {items.map((a) => {
                const on = highlight === a.key;
                const usual = [
                  a.engagement ? `Engagement: ${engagementLabel(Math.round(a.engagement.mean))}` : null,
                  a.energy ? `Energy: ${energyEffectLabel(Math.round(a.energy.mean))}` : null,
                ].filter(Boolean);
                return (
                  <li key={a.key}>
                    <button type="button" className={on ? 'gtj-activity on' : 'gtj-activity'} aria-pressed={on} onClick={() => onHighlight(on ? null : a.key)}>
                      <span className="gtj-activity-name">{a.name}</span>
                      <span className="gtj-activity-meta">
                        Logged {times(a.count)}
                        {a.flow > 0 && ` · Flow ${times(a.flow)}`}
                      </span>
                      {usual.length > 0 && <span className="gtj-activity-meta">{usual.join(' · ')}</span>}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
    </>
  );
}

function TrendDayLine({ date, entries, today }: { date: string; entries: GtjEntry[]; today: string }) {
  const that = entries.filter((e) => e.date === date);
  const prevDay = addDays(today, -1);
  return (
    <p className="small gtj-trend-day">
      <strong>{date === today ? 'Today' : date === prevDay ? 'Yesterday' : shortDate(date)}:</strong>{' '}
      {that.length ? that.map((e) => [e.activity ?? 'unnamed', e.flow ? '(Flow)' : ''].join(' ').trim()).join(', ') : 'nothing logged in the journal'}
    </p>
  );
}

function AeiouNotes({ entries }: { entries: GtjEntry[] }) {
  const groups = AEIOU.map((a) => ({ a, notes: entries.filter((e) => e.aeiou[a.key]).map((e) => ({ e, text: e.aeiou[a.key]! })) })).filter((g) => g.notes.length);
  if (!groups.length) return null;
  return (
    <section className="section">
      <h2 className="section-title">What you noticed (AEIOU)</h2>
      {groups.map(({ a, notes }) => (
        <div key={a.key} className="gtj-group">
          <h3 className="gtj-group-title">{a.label}</h3>
          <ul className="plain-list gtj-notes">
            {notes.map(({ e, text }) => (
              <li key={e.id}>
                <span className="reflective">{text}</span>
                <span className="faint small">
                  {' '}
                  · {e.activity ?? 'unnamed'}, {shortDate(e.date)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}

