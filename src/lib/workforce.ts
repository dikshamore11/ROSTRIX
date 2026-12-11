/** Shared workforce vocabularies: labels and display metadata for domain enums. */
import type { BadgeTone } from '@/components/ui/Badge'
import type { Designation, EmploymentStatus, ShiftId, Weekday } from '@/types/domain'

export const DESIGNATIONS: readonly Designation[] = [
  'Pod Lead',
  'Subject Matter Expert',
  'Senior Associate',
  'Associate',
  'Quality Analyst',
  'Trainee',
]

export const SHIFTS: Record<ShiftId, { label: string; hours: string }> = {
  morning: { label: 'Morning', hours: '06:00–15:00' },
  general: { label: 'General', hours: '09:00–18:00' },
  evening: { label: 'Evening', hours: '14:00–23:00' },
  night: { label: 'Night', hours: '22:00–07:00' },
}

export const SHIFT_IDS = Object.keys(SHIFTS) as ShiftId[]

/** Factory shift hours (`HH:MM–HH:MM`), before any Settings override. */
export const DEFAULT_SHIFT_HOURS: Record<ShiftId, string> = Object.fromEntries(SHIFT_IDS.map((id) => [id, SHIFTS[id].hours])) as Record<ShiftId, string>

/** Applies configured shift timings (Settings → Roster). Hours are validated by the settings service. */
export function setShiftHours(hours: Record<ShiftId, string>) {
  for (const id of SHIFT_IDS) SHIFTS[id].hours = hours[id] ?? DEFAULT_SHIFT_HOURS[id]
}

export const formatShift = (shift: ShiftId) => `${SHIFTS[shift].label} · ${SHIFTS[shift].hours}`

const toMinutes = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number)
  return h * 60 + m
}

/** Shift window in minutes from midnight of its day; overnight shifts end after 1440. */
export function shiftWindow(shift: ShiftId): { start: number; end: number } {
  const [start, end] = SHIFTS[shift].hours.split('–').map(toMinutes)
  return { start, end: end <= start ? end + 1440 : end }
}

/** True when a `prev` shift worked on one day is still running when the `next` shift starts the following day. */
export const shiftsOverlapAcrossDays = (prev: ShiftId, next: ShiftId) => shiftWindow(prev).end > 1440 + shiftWindow(next).start

/** Ordered Monday-first; index matches `WEEKDAY_BY_JS_DAY` lookups. */
export const WEEKDAYS: ReadonlyArray<{ id: Weekday; short: string; label: string }> = [
  { id: 'mon', short: 'Mon', label: 'Monday' },
  { id: 'tue', short: 'Tue', label: 'Tuesday' },
  { id: 'wed', short: 'Wed', label: 'Wednesday' },
  { id: 'thu', short: 'Thu', label: 'Thursday' },
  { id: 'fri', short: 'Fri', label: 'Friday' },
  { id: 'sat', short: 'Sat', label: 'Saturday' },
  { id: 'sun', short: 'Sun', label: 'Sunday' },
]

/** JS Date#getDay() (0 = Sunday) → Weekday id. */
export const WEEKDAY_BY_JS_DAY: readonly Weekday[] = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat']

export const formatWeeklyOff = (days: Weekday[]) =>
  WEEKDAYS.filter((d) => days.includes(d.id))
    .map((d) => d.label)
    .join(' & ') || 'Not set'

export const EMPLOYMENT_STATUS: Record<EmploymentStatus, { label: string; tone: BadgeTone }> = {
  active: { label: 'Active', tone: 'success' },
  on_leave: { label: 'On leave', tone: 'warning' },
  inactive: { label: 'Inactive', tone: 'neutral' },
}

export const EMPLOYMENT_STATUSES = Object.keys(EMPLOYMENT_STATUS) as EmploymentStatus[]

export const EMAIL_DOMAIN = 'rostrix-ops.example'
