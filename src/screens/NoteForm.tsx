import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router';
import { db, getMeta, setMeta } from '../data/db';
import { removeCheckIn, saveCheckIn } from '../data/actions';
import { newId } from '../data/repo';
import type { CheckIn } from '../data/types';
import { deviceTimeZone, instantFromWallClock, localFields, wallClock } from '../lib/time';
import { asNote } from '../lib/extra';
import { asGoodTimeReflection, isGoodTimeReflection, REFLECTION_PROMPTS } from '../lib/goodTime';
import { GtjBadge } from '../components/GoodTimeFields';
import { WhenPicker, type WhenPreset } from '../components/WhenPicker';
import { ConfirmDialog } from '../components/ConfirmDialog';

/**
 * A thought or realisation, on its own: just words and when. Saved as a
 * check-in with no scales (marked as a note), so it sits in History alongside
 * check-ins and is included in exports and, later, analysis.
 */

const DRAFT_KEY = 'draft:new-note';
const REFLECTION_DRAFT_KEY = 'draft:new-gtj-reflection';
const DRAFT_MAX_AGE_MS = 6 * 60 * 60 * 1000;
const MAX = 20000;

interface Draft {
  text: string;
  date: string;
  time: string;
  timezone: string;
  timeEdited: boolean;
  startedAt: number;
  preset?: WhenPreset;
}

function newDraft(): Draft {
  const tz = deviceTimeZone();
  const { date, time } = wallClock(new Date(), tz);
  return { text: '', date, time: time.slice(0, 5), timezone: tz, timeEdited: false, startedAt: Date.now() };
}

export function NoteForm() {
  const { id } = useParams();
  const [search] = useSearchParams();
  const wantsReflection = search.get('kind') === 'gtj-reflection';
  const [initial, setInitial] = useState<{ draft: Draft; existing: CheckIn | null } | 'missing' | null>(null);

  useEffect(() => {
    let live = true;
    (async () => {
      if (id) {
        const c = await db.check_ins.get(id);
        if (!live) return;
        setInitial(
          c
            ? { draft: { text: c.thought ?? '', date: c.local_date, time: c.local_time.slice(0, 5), timezone: c.timezone, timeEdited: false, startedAt: Date.now() }, existing: c }
            : 'missing',
        );
      } else {
        const saved = await getMeta<Draft>(db, wantsReflection ? REFLECTION_DRAFT_KEY : DRAFT_KEY);
        if (live) setInitial({ draft: saved && Date.now() - saved.startedAt < DRAFT_MAX_AGE_MS ? saved : newDraft(), existing: null });
      }
    })();
    return () => {
      live = false;
    };
  }, [id, wantsReflection]);

  if (initial === null) return null;
  if (initial === 'missing')
    return (
      <main className="page">
        <p className="empty">This thought no longer exists.</p>
      </main>
    );
  const reflection = initial.existing ? isGoodTimeReflection(initial.existing) : wantsReflection;
  return <Form key={`${id ?? 'new'}:${reflection}`} initial={initial.draft} existing={initial.existing} reflection={reflection} />;
}

function Form({ initial, existing, reflection }: { initial: Draft; existing: CheckIn | null; reflection: boolean }) {
  const draftKey = reflection ? REFLECTION_DRAFT_KEY : DRAFT_KEY;
  const navigate = useNavigate();
  const [draft, setDraft] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [clock, setClock] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setClock(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);
  const isNew = existing === null;
  const at = draft.timeEdited ? instantFromWallClock(draft.date, draft.time, draft.timezone) : isNew ? new Date(draft.startedAt) : new Date(existing.observed_at);
  const isFuture = at.getTime() > clock + 60_000;
  const canSave = draft.text.trim() !== '' && !isFuture && !saving;

  // Keep an unsaved new thought if the app is closed.
  const firstRender = useRef(true);
  useEffect(() => {
    if (!isNew) return;
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    const t = setTimeout(() => {
      if (draft.text.trim()) void setMeta(db, draftKey, draft);
      else void db.meta.delete(draftKey);
    }, 400);
    return () => clearTimeout(t);
  }, [draft, isNew, draftKey]);

  const save = async () => {
    if (!canSave) return;
    setSaving(true);
    const local =
      !isNew && !draft.timeEdited
        ? { observed_at: existing.observed_at, timezone: existing.timezone, local_date: existing.local_date, local_time: existing.local_time }
        : localFields(at, draft.timezone);
    const record: CheckIn = {
      id: existing?.id ?? newId(),
      ...local,
      mood: null, energy: null, anxiety: null, pressure: null,
      body_tags: existing?.body_tags ?? [], context_tags: existing?.context_tags ?? [], need_tags: existing?.need_tags ?? [],
      thought: draft.text.trim().slice(0, MAX),
      preceding: existing?.preceding ?? null,
      events: existing?.events ?? [],
      extra: reflection ? asGoodTimeReflection(asNote(existing?.extra ?? {})) : asNote(existing?.extra ?? {}),
      created_at: existing?.created_at ?? new Date().toISOString(),
      updated_at: '',
    };
    await saveCheckIn(record);
    if (isNew) {
      await db.meta.delete(draftKey);
      navigate('/', { replace: true, state: { saved: true } });
    } else navigate(-1);
  };

  const cancel = async () => {
    if (isNew) await db.meta.delete(draftKey);
    navigate(-1);
  };

  return (
    <main className="page checkin-form note-form">
      <div className="page-head">
        <h1>{reflection ? (isNew ? 'Weekly reflection' : 'Edit reflection') : isNew ? 'A thought' : 'Edit thought'}</h1>
        <span className="spacer" />
        <button type="button" className="button quiet" onClick={cancel}>
          {isNew ? 'Discard' : 'Cancel'}
        </button>
      </div>

      {reflection && (
        <div className="gtj-prompts">
          <p className="section-title">
            Good Time Journal <GtjBadge />
          </p>
          <ul className="plain-list">
            {REFLECTION_PROMPTS.map((q) => (
              <li key={q}>{q}</li>
            ))}
          </ul>
        </div>
      )}

      <label className="field thought-field note-field">
        <span className="visually-hidden">{reflection ? 'Your reflection' : 'Your thought'}</span>
        <textarea
          value={draft.text}
          rows={8}
          maxLength={MAX}
          autoFocus={isNew}
          placeholder={reflection ? 'Looking back over this week’s check-ins…' : 'A thought, a realisation, something you noticed…'}
          onChange={(e) => setDraft((d) => ({ ...d, text: e.target.value }))}
        />
      </label>

      <WhenPicker
        value={{ date: draft.date, time: draft.time, timezone: draft.timezone, timeEdited: draft.timeEdited, preset: draft.preset ?? (draft.timeEdited ? 'custom' : 'now') }}
        isNew={isNew}
        isFuture={isFuture}
        onChange={(patch) => setDraft((d) => ({ ...d, ...patch }))}
      />

      <div className="save-bar">
        <div className="inner">
          <button type="button" className="button primary" disabled={!canSave} onClick={save}>
            {saving ? 'Saving…' : 'Save'}
          </button>
        </div>
      </div>

      {!isNew && (
        <div className="section">
          <button type="button" className="button quiet danger" onClick={() => setConfirmDelete(true)}>Delete this thought</button>
        </div>
      )}

      <ConfirmDialog
        open={confirmDelete}
        title="Delete this thought?"
        body="It will be permanently removed from this device and from your account. This can’t be undone."
        confirmLabel="Delete"
        onCancel={() => setConfirmDelete(false)}
        onConfirm={async () => {
          setConfirmDelete(false);
          if (existing) await removeCheckIn(existing.id);
          navigate(-1);
        }}
      />
    </main>
  );
}
