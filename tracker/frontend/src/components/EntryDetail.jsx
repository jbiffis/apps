import { dayHeading, timeLabel } from '../lib/format.js'
import { Close, DynamicIcon } from '../icons/index.jsx'

// Bottom sheet with one logged entry's full details and Edit / Delete. Shared
// by History and Home's Today feed.
export default function EntryDetail({ entry, icon, formatValue, onEdit, onDelete, onClose }) {
  return (
    <div className="fixed inset-0 z-30 mx-auto max-w-[480px]" role="dialog" aria-modal="true" aria-label="Entry detail">
      <button aria-label="Close" onClick={onClose} className="absolute inset-0 h-full w-full bg-black/40" />
      <div className="absolute inset-x-0 bottom-0 max-h-[80vh] overflow-y-auto rounded-t-3xl border-t border-line bg-surface p-4 pb-8">
        <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-line" />
        <div className="mb-4 flex items-center gap-3">
          <span className="grid h-11 w-11 place-items-center rounded-2xl bg-accent-2 text-accent-ink">
            <DynamicIcon name={icon} size={22} />
          </span>
          <div className="flex-1">
            <h2 className="font-display text-[20px] font-extrabold text-ink">{entry.eventType?.name || entry.eventType?.slug}</h2>
            <p className="font-mono text-[11px] text-ink-3">
              {dayHeading(entry.occurredAt)} · {timeLabel(entry.occurredAt)}
            </p>
          </div>
          <button onClick={onClose} aria-label="Close"
            className="grid h-8 w-8 place-items-center rounded-full border border-line bg-bg text-ink-2">
            <Close size={16} />
          </button>
        </div>

        {(entry.options || []).length > 0 && (
          <dl className="mb-3 space-y-2">
            {entry.options.map((o, i) => (
              <div key={i} className="flex items-start justify-between gap-3 rounded-xl border border-line bg-bg px-3 py-2">
                <dt className="font-mono text-[10px] uppercase tracking-[0.08em] text-ink-3">{o.property}</dt>
                <dd className="text-right font-body text-[13px] font-semibold text-ink">
                  {formatValue(o)}
                </dd>
              </div>
            ))}
          </dl>
        )}

        {entry.note && (
          <div className="rounded-xl border border-line bg-bg px-3 py-2">
            <p className="mb-1 font-mono text-[10px] uppercase tracking-[0.08em] text-ink-3">Note</p>
            <p className="font-body text-[13px] text-ink">{entry.note}</p>
          </div>
        )}

        <div className="mt-4 flex gap-2">
          <button onClick={onDelete}
            className="flex-1 rounded-[14px] border border-line bg-bg px-4 py-3 font-display text-[14px] font-bold text-warn">
            Delete
          </button>
          <button onClick={onEdit}
            className="flex-1 rounded-[14px] border border-line bg-bg px-4 py-3 font-display text-[14px] font-bold text-ink">
            Edit entry
          </button>
        </div>
      </div>
    </div>
  )
}
