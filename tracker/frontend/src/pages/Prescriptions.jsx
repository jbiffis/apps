import { useNavigate } from 'react-router-dom'
import { useApi } from '../hooks/useApi.js'
import { useNow } from '../hooks/useNow.js'
import { doseWindow, dosingText, prescriptionsPath } from '../lib/prescriptions.js'
import { Back, Chevron, DynamicIcon, Plus } from '../icons/index.jsx'

const GROUPS = [
  ['Current', ['current']],
  ['Upcoming', ['upcoming']],
  ['Past', ['superseded', 'ended']],
]

const dateText = (iso) => new Date(`${iso}T00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })

export default function Prescriptions() {
  const navigate = useNavigate()
  const now = useNow()
  const { data, error } = useApi(prescriptionsPath())

  return (
    <div className="mx-auto flex min-h-full max-w-[480px] flex-col bg-bg">
      <header className="flex items-center gap-3 px-[18px] pb-2.5 pt-3">
        <button onClick={() => navigate(-1)} aria-label="Back"
          className="grid h-9 w-9 place-items-center rounded-full border border-line bg-surface text-ink-2">
          <Back size={18} />
        </button>
        <h1 className="flex-1 font-display text-[22px] font-extrabold text-ink">Prescriptions</h1>
        <button onClick={() => navigate('/prescriptions/new')}
          className="flex items-center gap-1 rounded-full bg-accent px-3 py-2 font-body text-[12px] font-semibold text-white">
          <Plus size={14} /> Add
        </button>
      </header>

      <main className="flex-1 space-y-5 px-[18px] pb-10">
        {error && <p className="font-body text-[13px] text-warn">Couldn’t load your prescriptions.</p>}
        {!data && !error && <p className="font-body text-[13px] text-ink-3">Loading…</p>}
        {data?.length === 0 && (
          <p className="font-body text-[13px] text-ink-3">
            None yet. Add one to see on Home when you last took a medication and when the next dose is.
          </p>
        )}
        {data && GROUPS.map(([title, phases]) => {
          const items = data.filter((p) => phases.includes(p.phase))
          if (!items.length) return null
          return (
            <section key={title} className="space-y-2">
              <h2 className="font-display text-[15px] font-bold text-ink">{title}</h2>
              <ul className="space-y-2">
                {items.map((p) => (
                  <li key={p.id}>
                    <button onClick={() => navigate(`/prescriptions/${p.id}`)}
                      className="flex w-full items-center gap-3 rounded-2xl border border-line bg-surface px-3 py-2.5 text-left">
                      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-accent-2 text-accent-ink">
                        <DynamicIcon name={p.tracker.icon} size={18} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block font-body text-[13px] font-semibold text-ink">{p.tracker.name}</span>
                        <span className="block font-body text-[12px] text-ink-2">{dosingText(p)}</span>
                        {p.status && <span className="block font-body text-[12px] text-ink-2">{doseWindow(p, now).detail}</span>}
                        <span className="block font-mono text-[10px] text-ink-3">
                          {p.phase === 'superseded' && 'Replaced by a newer one · '}
                          {dateText(p.startDate)}{p.endDate ? ` – ${dateText(p.endDate)}` : ' – no end date'}
                          {p.prescriber ? ` · ${p.prescriber}` : ''}
                        </span>
                      </span>
                      <Chevron size={16} className="shrink-0 text-ink-3" />
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )
        })}
        <p className="font-body text-[11px] text-ink-3">
          Only you can see these. Times come from the doses you log and the instructions you entered; the
          app doesn’t check for interactions or for ingredients shared between medications.
        </p>
      </main>
    </div>
  )
}
