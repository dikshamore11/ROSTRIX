const LOCALE = 'en-IN'

export function addDays(date: Date, days: number): Date {
  const next = new Date(date)
  next.setDate(next.getDate() + days)
  return next
}

/** Local-time yyyy-mm-dd (avoids the UTC shift of toISOString). */
export function toIsoDate(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function parseIsoDate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, m - 1, d)
}

/** Next occurrence (today or later) of a fixed annual date. `month` is 0-based. */
export function nextAnnualDate(month: number, day: number, from = new Date()): Date {
  const today = new Date(from.getFullYear(), from.getMonth(), from.getDate())
  const candidate = new Date(today.getFullYear(), month, day)
  return candidate < today ? new Date(today.getFullYear() + 1, month, day) : candidate
}

export function formatLongDate(date: Date): string {
  return date.toLocaleDateString(LOCALE, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
}

export function formatShortDate(iso: string): string {
  return parseIsoDate(iso).toLocaleDateString(LOCALE, { day: 'numeric', month: 'short' })
}

export function formatDateRange(startIso: string, endIso: string): string {
  return startIso === endIso ? formatShortDate(startIso) : `${formatShortDate(startIso)} – ${formatShortDate(endIso)}`
}

/** Inclusive number of calendar days between two ISO dates. */
export function daysBetween(startIso: string, endIso: string): number {
  const ms = parseIsoDate(endIso).getTime() - parseIsoDate(startIso).getTime()
  return Math.round(ms / 86_400_000) + 1
}

export function formatRelativeTime(iso: string, now = Date.now()): string {
  const minutes = Math.max(0, Math.round((now - new Date(iso).getTime()) / 60_000))
  if (minutes < 1) return 'Just now'
  if (minutes < 60) return `${minutes} min ago`
  const hours = Math.round(minutes / 60)
  if (hours < 24) return `${hours}h ago`
  const days = Math.round(hours / 24)
  return days === 1 ? 'Yesterday' : `${days}d ago`
}

export function getGreeting(date = new Date()): string {
  const hour = date.getHours()
  if (hour < 12) return 'Good morning'
  if (hour < 17) return 'Good afternoon'
  return 'Good evening'
}

export interface MonthOption {
  /** yyyy-mm */
  value: string
  label: string
}

export function toMonthKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
}

export function formatMonthKey(key: string): string {
  const [y, m] = key.split('-').map(Number)
  return new Date(y, m - 1, 1).toLocaleDateString(LOCALE, { month: 'long', year: 'numeric' })
}

/** Months from `back` months ago to `ahead` months ahead of the reference date. */
export function getMonthOptions(back = 3, ahead = 6, reference = new Date()): MonthOption[] {
  const options: MonthOption[] = []
  for (let offset = -back; offset <= ahead; offset++) {
    const d = new Date(reference.getFullYear(), reference.getMonth() + offset, 1)
    const value = toMonthKey(d)
    options.push({ value, label: formatMonthKey(value) })
  }
  return options
}
