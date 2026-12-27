import { DynamicIcon } from '../icons/index.jsx'
import { amountText, doseWindow, dosingText, whenLabel } from '../lib/prescriptions.js'

/** Home hero card for one current prescription. Tapping it logs a dose. */
export default function PrescriptionCard({ prescription: p, now, onClick }) {
  const w = doseWindow(p, now)
  const solid = w.state !== 'wait'
  const muted = solid ? 'opacity-85' : 'text-ink-3'
  const { lastTakenAt, lastAmount, takenLast24h } = p.status
  return (
    <button
      onClick={onClick}
      aria-label={`Log ${p.tracker.name}`}
      className={`qcard flex w-full flex-col gap-2 text-left ${solid ? 'qcard-primary' : ''}`}
      style={{
        minHeight: 0,
        ...(w.state === 'late' ? { background: 'var(--warn)' } : {}),
      }}
    >
      <div className="flex w-full items-center gap-3">
        <span className={`grid h-[34px] w-[34px] shrink-0 place-items-center rounded-xl ${solid ? 'bg-white/20' : 'bg-accent-2 text-accent-ink'}`}>
          <DynamicIcon name={p.tracker.icon} size={20} />
        </span>
        <div className="min-w-0 flex-1">
          <p className={`truncate font-body text-[14px] font-semibold ${solid ? '' : 'text-ink'}`}>{p.tracker.name}</p>
          <p className={`font-body text-[11px] ${muted}`}>{dosingText(p)}</p>
        </div>
      </div>
      <div>
        <p className={`font-display text-[22px] font-extrabold leading-tight ${solid ? '' : 'text-ink'}`}>{w.headline}</p>
        <p className={`font-body text-[13px] ${solid ? '' : 'text-ink-2'}`}>{w.detail}</p>
        {w.reason && <p className={`font-body text-[12px] ${solid ? '' : 'text-ink-2'}`}>{w.reason}</p>}
      </div>
      <div className={`h-[5px] w-full overflow-hidden rounded-full ${solid ? 'bg-white/25' : 'bg-surface-2'}`}>
        <div className={`h-full rounded-full ${solid ? 'bg-white' : 'bg-accent'}`}
          style={{ width: `${Math.round(Math.min(1, Math.max(0, w.progress)) * 100)}%` }} />
      </div>
      <p className={`font-mono text-[10px] ${muted}`}>
        {lastTakenAt
          ? `Last taken ${whenLabel(lastTakenAt, now)}${lastAmount != null ? ` (${amountText(lastAmount, p.doseUnit)})` : ''}`
          : 'Tap to log a dose'}
        {p.maxPerDay ? ` · ${takenLast24h} of ${p.maxPerDay} in 24h` : ''}
      </p>
    </button>
  )
}
