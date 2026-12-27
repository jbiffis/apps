import { dayKey, timeLabel } from './format.js'

/** The caller's prescriptions; "in date today" is judged in the browser's zone. */
export const prescriptionsPath = () =>
  `/prescriptions?tz=${encodeURIComponent(Intl.DateTimeFormat().resolvedOptions().timeZone)}`

// [value, singular, plural]
export const DOSE_UNITS = [
  ['tablet', 'tablet', 'tablets'], ['capsule', 'capsule', 'capsules'], ['mg', 'mg', 'mg'],
  ['mL', 'mL', 'mL'], ['puff', 'puff', 'puffs'], ['drop', 'drop', 'drops'],
  ['injection', 'injection', 'injections'], ['patch', 'patch', 'patches'],
]

export function amountText(n, unit) {
  const [, one, many] = DOSE_UNITS.find(([u]) => u === unit) || [unit, unit, unit]
  return `${n} ${n <= 1 ? one : many}`
}

const range = (a, b) => (a === b ? `${a}` : `${a}–${b}`)

/** "2 tablets every 4–6 hours as needed, max 6 per day" */
export function dosingText(p) {
  const dose = p.doseMin === p.doseMax
    ? amountText(p.doseMin, p.doseUnit)
    : `${p.doseMin}–${amountText(p.doseMax, p.doseUnit)}`
  let timing
  if (p.timesPerDay) timing = p.timesPerDay === 1 ? 'once a day' : `${p.timesPerDay} times a day`
  else {
    const hours = range(p.intervalMinMinutes / 60, p.intervalMaxMinutes / 60)
    timing = hours === '1' ? 'every hour' : `every ${hours} hours`
  }
  return `${dose} ${timing}${p.asNeeded ? ' as needed' : ''}${p.maxPerDay ? `, max ${p.maxPerDay} per day` : ''}`
}

/** "6:52 PM", with the day when it isn't today. */
export function whenLabel(date, now = new Date()) {
  const time = timeLabel(date)
  const k = dayKey(date)
  if (k === dayKey(now)) return time
  const shift = (n) => { const d = new Date(now); d.setDate(d.getDate() + n); return dayKey(d) }
  if (k === shift(1)) return `${time} tomorrow`
  if (k === shift(-1)) return `${time} yesterday`
  return `${time} on ${new Date(date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`
}

function durationText(ms) {
  const min = Math.max(1, Math.ceil(ms / 60000))
  if (min < 60) return `${min}m`
  const h = Math.floor(min / 60)
  if (h >= 48) return `${Math.round(h / 24)} days`
  return min % 60 ? `${h}h ${min % 60}m` : `${h}h`
}

/**
 * What to show for a current prescription at `now`. `state`:
 * wait (window not open) | open | late (window has closed; scheduled meds only).
 * `headline` + `short` fit the small Home card; `detail` is the full sentence.
 * Wording states what the label allows, never that a dose is safe.
 */
export function doseWindow(p, now = new Date()) {
  const { lastTakenAt, opensAt, closesAt, limitedByMax } = p.status
  const opens = opensAt && new Date(opensAt)
  const closes = closesAt && new Date(closesAt)
  const ranged = opens && closes && closes > opens

  if (opens && now < opens) {
    const at = whenLabel(opens, now)
    // The countdown already says which day, unless it's more than a day off.
    const soon = opens - now < 86400000
    const span = ranged && soon ? `${timeLabel(opens)} – ${timeLabel(closes)}` : soon ? timeLabel(opens) : at
    return {
      state: 'wait',
      headline: durationText(opens - now),
      short: `${limitedByMax ? 'Max reached, next' : 'Next'} ${span}`,
      detail: `${p.asNeeded ? 'Available' : 'Next dose'} ${ranged
        ? `${dayKey(opens) === dayKey(closes) ? timeLabel(opens) : at} – ${whenLabel(closes, now)}`
        : `at ${at}`}`,
      reason: limitedByMax ? `Daily max of ${amountText(p.maxPerDay, p.doseUnit)} reached` : null,
      opens,
      progress: lastTakenAt ? (now - new Date(lastTakenAt)) / (opens - new Date(lastTakenAt)) : 0,
    }
  }
  const base = { reason: null, opens, progress: 1 }
  if (!opens) {
    return { ...base, state: 'open', headline: 'Ready', short: 'Log first dose', detail: 'No doses logged yet' }
  }
  if (closes && now < closes) {
    return { ...base, state: 'open', headline: p.asNeeded ? 'Ready' : 'Due now', short: `Until ${whenLabel(closes, now)}`, detail: `Window closes at ${whenLabel(closes, now)}` }
  }
  if (p.asNeeded || !closes) {
    return { ...base, state: 'open', headline: 'Ready', short: `Since ${whenLabel(opens, now)}`, detail: `Since ${whenLabel(opens, now)}` }
  }
  return {
    ...base,
    state: ranged ? 'late' : 'open',
    headline: ranged ? 'Overdue' : 'Due now',
    short: `Since ${whenLabel(ranged ? closes : opens, now)}`,
    detail: ranged ? `Window closed at ${whenLabel(closes, now)}` : `Since ${whenLabel(opens, now)}`,
  }
}

/** Current prescriptions, soonest available first. */
export function currentByAvailability(list) {
  const at = (p) => (p.status.opensAt ? new Date(p.status.opensAt).getTime() : 0)
  return (list || []).filter((p) => p.phase === 'current').sort((a, b) => at(a) - at(b))
}
