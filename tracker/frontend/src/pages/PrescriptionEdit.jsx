import { useMemo, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { api } from '../api.js'
import { useApi } from '../hooks/useApi.js'
import { flattenLeaves } from '../lib/catalog.js'
import { dayKey } from '../lib/format.js'
import { DOSE_UNITS, prescriptionsPath } from '../lib/prescriptions.js'
import { Back } from '../icons/index.jsx'

const str = (v) => (v == null ? '' : String(v))
const hours = (min) => (min == null ? '' : String(Math.round((min / 60) * 100) / 100))

// The form holds strings; a range's second box is left blank when both ends match.
function toForm(p) {
  return {
    eventTypeSlug: p?.tracker?.slug ?? '',
    ...dosingFields(p),
    startDate: p?.startDate ?? dayKey(new Date()),
    endDate: p?.endDate ?? '',
    prescriber: p?.prescriber ?? '',
    pharmacy: p?.pharmacy ?? '',
    issuedOn: p?.issuedOn ?? '',
  }
}

// Shared by a saved prescription and a draft read from pasted text.
function dosingFields(p) {
  const second = (a, b) => (b == null || a === b ? null : b)
  return {
    doseMin: str(p?.doseMin ?? p?.doseMax),
    doseMax: str(p?.doseMin == null ? null : second(p.doseMin, p.doseMax)),
    doseUnit: p ? p.doseUnit ?? '' : 'tablet',
    timing: p?.timesPerDay ? 'daily' : 'interval',
    intervalMin: hours(p?.intervalMinMinutes ?? p?.intervalMaxMinutes),
    intervalMax: hours(p?.intervalMinMinutes == null ? null : second(p.intervalMinMinutes, p.intervalMaxMinutes)),
    timesPerDay: str(p?.timesPerDay),
    asNeeded: !!p?.asNeeded,
    maxPerDay: str(p?.maxPerDay),
    instructions: p?.instructions ?? '',
  }
}

/** Returns { body } ready for the API, or { error } to show. */
function toRequest(f) {
  const num = (s) => (s.trim() === '' ? null : Number(s))
  const doseMin = num(f.doseMin)
  const doseMax = num(f.doseMax) ?? doseMin
  const maxPerDay = num(f.maxPerDay)
  const interval = f.timing === 'interval'
  const from = num(f.intervalMin)
  const to = num(f.intervalMax) ?? from
  const times = num(f.timesPerDay)

  if (!f.eventTypeSlug) return { error: 'Choose a medication.' }
  if (!(doseMin > 0)) return { error: 'Enter how much to take.' }
  if (!f.doseUnit) return { error: 'Choose the unit for the dose.' }
  if (!(doseMax >= doseMin)) return { error: 'The larger dose can’t be below the smaller one.' }
  if (interval && !(from > 0)) return { error: 'Enter the hours between doses.' }
  if (interval && !(to >= from)) return { error: 'The longer time between doses can’t be below the shorter one.' }
  if (interval && to > 744) return { error: 'Doses can be at most 31 days apart.' }
  if (!interval && !(Number.isInteger(times) && times >= 1 && times <= 24)) return { error: 'Enter how many times a day (1–24).' }
  if (maxPerDay != null && !(maxPerDay >= doseMin)) return { error: 'The daily maximum is smaller than one dose.' }
  if (!f.startDate) return { error: 'Enter a start date.' }
  if (f.endDate && f.endDate < f.startDate) return { error: 'The end date is before the start date.' }

  return {
    body: {
      eventTypeSlug: f.eventTypeSlug,
      doseMin, doseMax, doseUnit: f.doseUnit,
      intervalMinMinutes: interval ? Math.round(from * 60) : null,
      intervalMaxMinutes: interval ? Math.round(to * 60) : null,
      timesPerDay: interval ? null : times,
      asNeeded: f.asNeeded,
      maxPerDay,
      startDate: f.startDate,
      endDate: f.endDate || null,
      instructions: f.instructions, prescriber: f.prescriber, pharmacy: f.pharmacy,
      issuedOn: f.issuedOn || null,
    },
  }
}

/** Add (/prescriptions/new) or edit (/prescriptions/:id) a prescription. */
export default function PrescriptionEdit() {
  const { id } = useParams()
  const list = useApi(prescriptionsPath(), { enabled: !!id })
  const catalog = useApi('/event-types?include=all')
  const existing = id ? list.data?.find((p) => p.id === id) : null

  if (!catalog.data || (id && !existing)) {
    const failed = catalog.error || list.error || list.data
    return (
      <p className="p-[18px] font-body text-[13px] text-ink-3">{failed ? 'Couldn’t load this prescription.' : 'Loading…'}</p>
    )
  }
  return <PrescriptionForm key={id || 'new'} existing={existing} catalog={catalog.data} />
}

function PrescriptionForm({ existing, catalog }) {
  const navigate = useNavigate()
  const location = useLocation()
  // 'default' = opened directly by URL, so there's no in-app page to go back to.
  const leave = () => (location.key === 'default' ? navigate('/prescriptions', { replace: true }) : navigate(-1))
  const [form, setForm] = useState(() => toForm(existing))
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const set = (patch) => setForm((f) => ({ ...f, ...patch }))
  const bind = (key) => ({ value: form[key], onChange: (e) => set({ [key]: e.target.value }) })

  const medications = useMemo(() => {
    const meds = flattenLeaves(catalog.filter((n) => n.slug === 'medication')).filter((n) => n.editable)
    // Keep the saved tracker selectable even if it isn't under Medication.
    if (existing && !meds.some((m) => m.slug === existing.tracker.slug)) meds.push(existing.tracker)
    return meds
  }, [catalog, existing])

  async function run(action) {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await action()
      leave()
    } catch {
      setError('Couldn’t save that. Check the values and try again.')
      setBusy(false)
    }
  }
  function save() {
    const { body, error: problem } = toRequest(form)
    if (problem) { setError(problem); return }
    run(() => (existing ? api.put(`/prescriptions/${existing.id}`, body) : api.post('/prescriptions', body)))
  }

  function applyDraft(draft) {
    set({
      ...dosingFields(draft),
      ...(draft.durationDays && form.startDate ? { endDate: addDays(form.startDate, draft.durationDays - 1) } : {}),
    })
  }

  return (
    <div className="mx-auto flex min-h-full max-w-[480px] flex-col bg-bg">
      <header className="flex items-center gap-3 px-[18px] pb-2.5 pt-3">
        <button onClick={leave} aria-label="Back"
          className="grid h-9 w-9 place-items-center rounded-full border border-line bg-surface text-ink-2">
          <Back size={18} />
        </button>
        <h1 className="font-display text-[22px] font-extrabold text-ink">{existing ? 'Edit prescription' : 'New prescription'}</h1>
      </header>

      <main className="flex-1 space-y-3 px-[18px] pb-6">
        <Card>
          <Field label="Medication">
            <select {...bind('eventTypeSlug')} className={INPUT}>
              <option value="">Choose…</option>
              {medications.map((m) => <option key={m.slug} value={m.slug}>{m.name}</option>)}
            </select>
          </Field>
          <button type="button" onClick={() => navigate('/new?parent=medication')} className="font-body text-[12px] text-accent">
            Not listed? Create the medication first
          </button>
        </Card>

        <DosingTextHelper onDraft={applyDraft} />

        <Card title="Dosing">
          <div className="flex gap-2">
            <Field label="Take"><NumberBox {...bind('doseMin')} /></Field>
            <Field label="Up to (optional)"><NumberBox {...bind('doseMax')} /></Field>
            <Field label="Unit">
              <select {...bind('doseUnit')} className={INPUT}>
                {!form.doseUnit && <option value="">Choose…</option>}
                {DOSE_UNITS.map(([value, , many]) => <option key={value} value={value}>{many}</option>)}
              </select>
            </Field>
          </div>
          <Field label="How often">
            <select {...bind('timing')} className={INPUT}>
              <option value="interval">Every so many hours</option>
              <option value="daily">Times per day</option>
            </select>
          </Field>
          {form.timing === 'interval' ? (
            <>
              <div className="flex gap-2">
                <Field label="Hours between doses"><NumberBox {...bind('intervalMin')} /></Field>
                <Field label="Up to (optional)"><NumberBox {...bind('intervalMax')} /></Field>
              </div>
              <Hint>For “every 4–6 hours”, enter 4 and 6: the dose window opens at 4 hours and closes at 6.</Hint>
            </>
          ) : (
            <>
              <Field label="Times per day"><NumberBox {...bind('timesPerDay')} /></Field>
              <Hint>Doses are assumed to be evenly spaced through 24 hours.</Hint>
            </>
          )}
          <label className="flex items-center gap-2 font-body text-[13px] text-ink">
            <input type="checkbox" checked={form.asNeeded} onChange={(e) => set({ asNeeded: e.target.checked })} />
            Only as needed
          </label>
          <Field label={`Max in 24 hours${form.doseUnit ? `, in ${DOSE_UNITS.find(([u]) => u === form.doseUnit)[2]}` : ''} (optional)`}>
            <NumberBox {...bind('maxPerDay')} />
          </Field>
          <Field label="Other instructions (optional)">
            <input {...bind('instructions')} maxLength={500} placeholder="e.g. Take with food" className={INPUT} />
          </Field>
        </Card>

        <Card title="Dates">
          <div className="flex gap-2">
            <Field label="Start"><input type="date" {...bind('startDate')} className={INPUT} /></Field>
            <Field label="End (optional)"><input type="date" {...bind('endDate')} className={INPUT} /></Field>
          </div>
        </Card>

        <Card title="Details (optional)">
          <Field label="Prescribed by"><input {...bind('prescriber')} maxLength={120} className={INPUT} /></Field>
          <Field label="Pharmacy"><input {...bind('pharmacy')} maxLength={120} className={INPUT} /></Field>
          <Field label="Issued on"><input type="date" {...bind('issuedOn')} className={INPUT} /></Field>
        </Card>

        {existing && (
          <button type="button" disabled={busy}
            onClick={() => (confirming ? run(() => api.del(`/prescriptions/${existing.id}`)) : setConfirming(true))}
            className="w-full rounded-[14px] border border-line bg-surface px-4 py-3 font-display text-[14px] font-bold text-warn disabled:opacity-50">
            {confirming ? 'Tap again to delete (logged doses are kept)' : 'Delete prescription'}
          </button>
        )}
      </main>

      <div className="sticky bottom-0 border-t border-line bg-bg px-[18px] py-3">
        {error && <p role="alert" className="mb-2 font-body text-[13px] text-warn">{error}</p>}
        <button type="button" onClick={save} disabled={busy}
          className="w-full rounded-[14px] px-4 py-3 font-display text-[15px] font-bold text-white shadow-md disabled:opacity-50"
          style={{ background: 'linear-gradient(160deg, var(--accent), var(--accent-deep))' }}>
          {busy ? 'Saving…' : 'Save prescription'}
        </button>
      </div>
    </div>
  )
}

/** Paste the label's dosing line and have Claude fill in the fields. Hidden if the server has no API key. */
function DosingTextHelper({ onDraft }) {
  const { data } = useApi('/prescriptions/parse')
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState(null) // { notes } | { failed }

  if (!data?.available) return null

  async function fill() {
    setBusy(true)
    setResult(null)
    try {
      const draft = await api.post('/prescriptions/parse', { text: text.trim() })
      onDraft(draft)
      setResult({ notes: draft.notes || [] })
    } catch {
      setResult({ failed: true })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card title="Fill in from the label">
      <Field label="Dosing instructions">
        <textarea value={text} onChange={(e) => setText(e.target.value)} rows={2} maxLength={500}
          placeholder="e.g. Take 1–2 tablets every 4–6 hours as needed. Max 8 per day." className={`${INPUT} resize-none`} />
      </Field>
      <Hint>This text is sent to Anthropic’s Claude to read. Type only the dosing, not names or prescription numbers.</Hint>
      <button type="button" onClick={fill} disabled={busy || !text.trim()}
        className="w-full rounded-[14px] border border-line bg-bg px-4 py-2.5 font-display text-[14px] font-bold text-ink disabled:opacity-50">
        {busy ? 'Reading…' : 'Fill in the fields'}
      </button>
      {result?.failed && (
        <p role="alert" className="font-body text-[12px] text-warn">Couldn’t read that. Try again, or fill in the fields below.</p>
      )}
      {result?.notes && (
        <div role="status" className="rounded-xl bg-accent-2 px-3 py-2 font-body text-[12px] text-accent-ink">
          <p className="font-semibold">Check the fields below against your label before saving.</p>
          {result.notes.map((n, i) => <p key={i} className="mt-1">{n}</p>)}
        </div>
      )}
    </Card>
  )
}

function addDays(date, n) {
  const d = new Date(`${date}T00:00`)
  d.setDate(d.getDate() + n)
  return dayKey(d)
}

const INPUT = 'w-full min-w-0 rounded-xl border border-line bg-bg px-3 py-2 font-body text-[14px] text-ink outline-none'

const NumberBox = (props) => <input type="number" inputMode="decimal" min="0" step="any" {...props} className={INPUT} />

const Hint = ({ children }) => <p className="font-body text-[11px] text-ink-3">{children}</p>

function Card({ title, children }) {
  return (
    <section className="space-y-3 rounded-qcard border border-line bg-surface p-4">
      {title && <h2 className="font-display text-[15px] font-bold text-ink">{title}</h2>}
      {children}
    </section>
  )
}

function Field({ label, children }) {
  return (
    <label className="flex min-w-0 flex-1 flex-col justify-end space-y-1">
      <span className="font-body text-[11px] text-ink-3">{label}</span>
      {children}
    </label>
  )
}
