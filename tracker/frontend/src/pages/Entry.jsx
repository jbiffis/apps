import { useMemo, useState } from 'react'
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { api, ApiError } from '../api.js'
import { useApi } from '../hooks/useApi.js'
import { useNow } from '../hooks/useNow.js'
import { amountText, doseWindow, dosingText, prescriptionsPath, whenLabel } from '../lib/prescriptions.js'
import FieldRenderer from '../components/FieldRenderer.jsx'
import TimeChips from '../components/TimeChips.jsx'
import { Back, DynamicIcon, Pencil } from '../icons/index.jsx'

// Initial value for a property so steppers/toggles start sensibly; selects and
// text start empty (and are validated if required).
function initialValue(p) {
  const w = p.preset?.widget
  const o = p.preset?.options || {}
  if (w === 'number' || w === 'dose' || w === 'duration') {
    return typeof o.default === 'number' ? o.default : (typeof o.min === 'number' ? o.min : 0)
  }
  if (w === 'bool') return false
  if (w === 'multi_select') return []
  return undefined
}

function hasValue(p, v) {
  const w = p.preset?.widget
  if (w === 'multi_select') return Array.isArray(v) && v.length > 0
  if (w === 'text') return typeof v === 'string' && v.trim() !== ''
  if (w === 'bool' || w === 'number' || w === 'dose' || w === 'duration') return v !== undefined && v !== null
  return v !== undefined && v !== null && v !== ''
}

export default function Entry() {
  const { slug } = useParams()
  const navigate = useNavigate()
  const location = useLocation()
  const [params] = useSearchParams()
  const editId = params.get('edit')
  const { data: type, loading, error } = useApi(`/event-types/${slug}`)
  const edit = useApi(`/logged-events/${editId}`, { enabled: !!editId })
  const editEntry = edit.data
  const prefs = useApi('/me/preferences')
  // A current prescription for this tracker sets the default dose and shows
  // when the label allows the next one (information only; logging is never blocked).
  const rxs = useApi(prescriptionsPath(), { enabled: !editId })
  const rx = rxs.data?.find((p) => p.phase === 'current' && p.tracker.slug === slug)
  const now = useNow()
  const ready = type && (editId ? editEntry : rxs.data || rxs.error)

  const properties = useMemo(() => type?.properties || [], [type])
  // Existing values when editing, keyed by property id (a
  // removed field's name can be reused by a different field).
  const editValues = useMemo(() => {
    const m = {}
    for (const o of editEntry?.options || []) m[o.propertyId] = o.value
    return m
  }, [editEntry])

  // `values`/`note`/`when` hold only user edits (null = untouched); untouched
  // fields fall back to the existing entry (edit) or the widget default. This
  // avoids seeding state in an effect, which this eslint config rejects.
  const [values, setValues] = useState({})
  const [when, setWhen] = useState(null)
  const [note, setNote] = useState(null)
  const [missing, setMissing] = useState([])
  const [submitError, setSubmitError] = useState('')
  const [busy, setBusy] = useState(false)
  const [flash, setFlash] = useState(false)

  // When editing, a field the entry has no value for (left blank, or added to
  // the tracker since) stays unset rather than picking up the widget default.
  const valueFor = (p) =>
    p.id in values ? values[p.id] : (editId ? editValues[p.id] : defaultValue(p))
  const defaultValue = (p) => (rx && p.id === rx.status.dosePropertyId ? rx.doseMin : initialValue(p))
  const setValue = (id, v) => setValues((prev) => ({ ...prev, [id]: v }))
  // Steppers/toggles always display some value, so an unset one needs a
  // placeholder to not look recorded.
  const isBlank = (p) =>
    !!editId && ['number', 'dose', 'duration', 'bool'].includes(p.preset?.widget) && !hasValue(p, valueFor(p))
  // Don't force old entries to fill in a field that became required later.
  const mustFill = (p) => p.required && (!editId || p.id in editValues)
  const effectiveWhen = when ?? (editEntry ? new Date(editEntry.occurredAt) : new Date())
  const effectiveNote = note ?? (editEntry?.note ?? '')

  function buildOptions() {
    const out = []
    for (const p of properties) {
      const v = valueFor(p)
      if (hasValue(p, v)) out.push({ propertyId: p.id, value: v })
    }
    return out
  }

  async function save({ another } = {}) {
    if (busy) return
    setSubmitError('')
    const miss = properties.filter((p) => mustFill(p) && !hasValue(p, valueFor(p))).map((p) => p.id)
    if (miss.length) {
      setMissing(miss)
      return
    }
    setMissing([])
    setBusy(true)
    const body = {
      eventTypeSlug: slug,
      occurredAt: effectiveWhen.toISOString(),
      note: effectiveNote.trim() || undefined,
      options: buildOptions(),
    }
    try {
      if (editId) {
        await api.put(`/logged-events/${editId}`, body)
        // Opened from History → back to it (it restores its place in the list).
        if (location.state?.from === 'history') navigate(-1)
        else navigate('/', { replace: true, state: { saved: { name: type?.name || 'Entry', verb: 'Updated', undoable: false } } })
      } else if (another) {
        await api.post('/logged-events', body)
        // stay on screen, reset to defaults, brief confirmation
        rxs.reload()
        setValues({})
        setNote('')
        setWhen(new Date())
        setFlash(true)
        setTimeout(() => setFlash(false), 1500)
      } else {
        const created = await api.post('/logged-events', body)
        navigate('/', { replace: true, state: { saved: { id: created.id, name: type?.name || 'Entry' } } })
      }
    } catch (e) {
      setSubmitError(e instanceof ApiError ? (e.message || 'Could not save.') : 'Could not save.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mx-auto flex min-h-full max-w-[480px] flex-col bg-bg">
      <header className="flex items-center gap-3 px-[18px] pb-2.5 pt-3">
        <button onClick={() => navigate(-1)} aria-label="Back"
          className="grid h-9 w-9 place-items-center rounded-full border border-line bg-surface text-ink-2">
          <Back size={18} />
        </button>
        <span className="grid h-9 w-9 place-items-center rounded-xl bg-accent-2 text-accent-ink">
          <DynamicIcon name={type?.icon} size={18} />
        </span>
        <h1 className="min-w-0 flex-1 truncate font-display text-[22px] font-extrabold text-ink">
          {editId ? 'Edit' : ''} {type?.name || 'Log'}
        </h1>
        {type?.editable && !editId && (
          <button onClick={() => navigate(`/edit/${slug}`)} aria-label="Edit tracker"
            className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-line bg-surface text-ink-2">
            <Pencil size={16} />
          </button>
        )}
      </header>

      <main className="flex-1 space-y-3 overflow-y-auto px-[18px] pb-40">
        {loading && <p className="font-body text-[13px] text-ink-3">Loading…</p>}
        {(error || edit.error) && <p className="font-body text-[13px] text-warn">Couldn’t load this {error ? 'tracker' : 'entry'}.</p>}

        {ready && (
          <>
            {rx && <PrescriptionNote prescription={rx} now={now} />}
            {properties.map((p) => (
              <div key={p.id}>
                {isBlank(p) ? (
                  <button type="button" onClick={() => setValue(p.id, initialValue(p))}
                    className="flex w-full items-center justify-between rounded-field border border-dashed border-line bg-surface px-4 py-3">
                    <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-ink-3">{p.name}</span>
                    <span className="font-body text-[12px] text-accent">Not recorded · Add</span>
                  </button>
                ) : (
                  <FieldRenderer property={p} value={valueFor(p)} onChange={(v) => setValue(p.id, v)} units={prefs.data} />
                )}
                {missing.includes(p.id) && (
                  <p className="mt-1 px-1 font-body text-[11px] text-warn">{p.name} is required.</p>
                )}
              </div>
            ))}

            <TimeChips value={effectiveWhen} onChange={setWhen} editing={!!editId} />

            <div className="rounded-field border border-line bg-surface px-4 py-3">
              <span className="mb-2 block font-mono text-[10px] uppercase tracking-[0.08em] text-ink-3">Note</span>
              <textarea
                value={effectiveNote} onChange={(e) => setNote(e.target.value)} rows={2} maxLength={280}
                placeholder="Optional…"
                className="w-full resize-none bg-transparent font-body text-[14px] text-ink outline-none placeholder:text-ink-3"
              />
            </div>

            {submitError && <p role="alert" className="px-1 font-body text-[13px] text-warn">{submitError}</p>}
          </>
        )}
      </main>

      {/* Sticky save bar — held back until an edited entry (or the prescription's
          dose) has loaded, so a quick tap can't save the wrong values. */}
      {ready && (
        <div className="sticky bottom-0 flex items-center gap-3 border-t border-line bg-bg px-[18px] py-3">
          {!editId && (
            <button
              type="button" onClick={() => save({ another: true })} disabled={busy}
              className="rounded-[14px] border border-line bg-surface px-4 py-3 font-display text-[14px] font-bold text-ink disabled:opacity-50">
              {flash ? 'Saved ✓' : 'Save another'}
            </button>
          )}
          <button
            type="button" onClick={() => save()} disabled={busy}
            className="flex-1 rounded-[14px] px-4 py-3 font-display text-[15px] font-bold text-white shadow-md disabled:opacity-50"
            style={{ background: 'linear-gradient(160deg, var(--accent), var(--accent-deep))' }}>
            {busy ? 'Saving…' : (editId ? 'Update' : 'Save')}
          </button>
        </div>
      )}
    </div>
  )
}

function PrescriptionNote({ prescription: p, now }) {
  const w = doseWindow(p, now)
  const early = w.state === 'wait'
  return (
    <div role="note" className={`rounded-field border bg-surface px-4 py-3 ${early ? 'border-warn' : 'border-line'}`}>
      <p className="font-body text-[13px] font-semibold text-ink">{dosingText(p)}</p>
      {p.instructions && <p className="font-body text-[12px] text-ink-2">{p.instructions}</p>}
      {early && (
        <p className="mt-1 font-body text-[12px] text-warn">
          {w.reason && `${w.reason}. `}Label allows the next dose at {whenLabel(w.opens, now)}.
        </p>
      )}
      <p className="mt-1 font-mono text-[10px] text-ink-3">
        {p.status.lastTakenAt ? `Last taken ${whenLabel(p.status.lastTakenAt, now)}` : 'No doses logged yet'}
        {p.maxPerDay ? ` · ${p.status.takenLast24h} of ${amountText(p.maxPerDay, p.doseUnit)} in 24h` : ''}
      </p>
    </div>
  )
}
