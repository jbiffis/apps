import { DynamicIcon } from '../icons/index.jsx'
import { doseWindow, whenLabel } from '../lib/prescriptions.js'

/**
 * Home hero card for one current prescription, the same size as the others.
 * Tapping it opens the log screen, which has the full dosing details.
 */
export default function PrescriptionCard({ prescription: p, now, onClick }) {
  const w = doseWindow(p, now)
  const solid = w.state !== 'wait'
  const { lastTakenAt } = p.status
  return (
    <button
      onClick={onClick}
      aria-label={`Log ${p.tracker.name}`}
      className={`qcard flex w-full min-w-0 flex-col justify-between text-left ${solid ? 'qcard-primary' : ''}`}
      style={w.state === 'late' ? { background: 'var(--warn)' } : undefined}
    >
      <div className="flex w-full items-start justify-between gap-1">
        <span className={`grid h-[34px] w-[34px] shrink-0 place-items-center rounded-xl ${solid ? 'bg-white/20' : 'bg-accent-2 text-accent-ink'}`}>
          <DynamicIcon name={p.tracker.icon} size={20} />
        </span>
        <span className={`text-right font-mono text-[10px] leading-tight ${solid ? '' : 'text-ink-3'}`}>
          {lastTakenAt ? <>Last<br />{whenLabel(lastTakenAt, now)}</> : 'No doses'}
        </span>
      </div>
      <div className="mt-2 w-full">
        <p className={`truncate font-body text-[13px] ${solid ? '' : 'text-ink-2'}`}>{p.tracker.name}</p>
        <p className={`whitespace-nowrap font-display text-[20px] font-extrabold leading-tight ${solid ? '' : 'text-ink'}`}>{w.headline}</p>
        <p className={`font-body text-[11px] leading-tight ${solid ? '' : 'text-ink-2'}`}>{w.short}</p>
        <div className={`mt-2 h-[5px] w-full overflow-hidden rounded-full ${solid ? 'bg-white/25' : 'bg-surface-2'}`}>
          <div className={`h-full rounded-full ${solid ? 'bg-white' : 'bg-accent'}`}
            style={{ width: `${Math.round(Math.min(1, Math.max(0, w.progress)) * 100)}%` }} />
        </div>
      </div>
    </button>
  )
}
