/** Brand vocabularies: industries, statuses, operating-calendar presets. */
import type { BadgeTone } from '@/components/ui/Badge'
import type { BrandStatus, HolidayPolicy, OperatingSchedule, Weekday } from '@/types/domain'
import { WEEKDAYS } from './workforce'

export const INDUSTRIES = [
  'Beauty & Personal Care',
  'Food & Beverage',
  'Fashion & Apparel',
  'Home & Living',
  'Pet Care',
  'Health & Wellness',
  'Baby & Kids',
  'Consumer Electronics',
  'Jewellery & Accessories',
  'Footwear & Sports',
] as const

export const BRAND_STATUS: Record<BrandStatus, { label: string; tone: BadgeTone; description: string }> = {
  active: { label: 'Active', tone: 'success', description: 'Live operations with staffing requirements.' },
  onboarding: { label: 'Onboarding', tone: 'info', description: 'Ramping up; coverage is tracked.' },
  paused: { label: 'Paused', tone: 'neutral', description: 'Operations suspended; no coverage required.' },
}
export const BRAND_STATUSES = Object.keys(BRAND_STATUS) as BrandStatus[]

export const HOLIDAY_POLICY: Record<HolidayPolicy, { label: string; description: string }> = {
  open: { label: 'Operate on public holidays', description: 'Staffing requirements apply on public holidays (holiday duty).' },
  closed: { label: 'Closed on public holidays', description: 'No staffing is required on public holidays.' },
}

const ALL_DAYS: Weekday[] = WEEKDAYS.map((d) => d.id)
const MON_SAT: Weekday[] = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat']

export type OperatingPresetId = 'all_year' | 'except_holidays' | 'sundays_holidays_off'

/** The three standard operating rules. Any other combination is "Custom". */
export const OPERATING_PRESETS: ReadonlyArray<{ id: OperatingPresetId; label: string; description: string; schedule: OperatingSchedule }> = [
  { id: 'all_year', label: '365 days', description: 'Every day, including Sundays and public holidays.', schedule: { days: ALL_DAYS, holidayPolicy: 'open' } },
  { id: 'except_holidays', label: 'All days except holidays', description: 'Seven days a week; closed on public holidays.', schedule: { days: ALL_DAYS, holidayPolicy: 'closed' } },
  { id: 'sundays_holidays_off', label: 'Sundays & holidays off', description: 'Monday to Saturday; closed on public holidays.', schedule: { days: MON_SAT, holidayPolicy: 'closed' } },
]

const sameDays = (a: Weekday[], b: Weekday[]) => a.length === b.length && a.every((d) => b.includes(d))

export function matchPreset(schedule: OperatingSchedule) {
  return OPERATING_PRESETS.find((p) => p.schedule.holidayPolicy === schedule.holidayPolicy && sameDays(p.schedule.days, schedule.days))
}

/** Days in Monday-first order, compressed into ranges: "Mon–Sat", "Mon, Wed, Fri". */
export function formatDays(days: Weekday[]): string {
  const idx = WEEKDAYS.map((d, i) => (days.includes(d.id) ? i : -1)).filter((i) => i >= 0)
  if (idx.length === 7) return 'Every day'
  if (idx.length === 0) return 'No days'
  const contiguous = idx.every((v, i) => i === 0 || v === idx[i - 1] + 1)
  if (contiguous && idx.length > 2) return `${WEEKDAYS[idx[0]].short}–${WEEKDAYS[idx[idx.length - 1]].short}`
  return idx.map((i) => WEEKDAYS[i].short).join(', ')
}

/** Human summary, e.g. "365 days" or "Mon–Fri · closed on holidays". */
export function describeSchedule(schedule: OperatingSchedule): string {
  const preset = matchPreset(schedule)
  if (preset) return preset.label
  return `${formatDays(schedule.days)} · ${schedule.holidayPolicy === 'open' ? 'open' : 'closed'} on holidays`
}

/** Brand coverage target used for on/below-target classification. */
/** Staffing coverage target in percent (live binding — configurable in Settings). */
export let COVERAGE_TARGET = 95
export const DEFAULT_COVERAGE_TARGET = 95
export function setCoverageTarget(percent: number) {
  COVERAGE_TARGET = percent
}
/** Text colour class for a coverage percentage relative to the target. */
export const coverageTone = (percent: number) =>
  percent >= COVERAGE_TARGET ? 'text-success' : percent >= COVERAGE_TARGET - 10 ? 'text-warning' : 'text-danger'

/** Days ahead (incl. today) used to forecast coverage. */
export const COVERAGE_WINDOW_DAYS = 14

/** Brand ID format: BR- followed by 3–5 digits. */
export const BRAND_ID_RE = /^BR-\d{3,5}$/i

/** Palette for brand avatars, assigned on create. */
export const BRAND_COLORS = ['#6366f1', '#ec4899', '#f59e0b', '#10b981', '#0ea5e9', '#8b5cf6', '#ef4444', '#14b8a6', '#f97316', '#84cc16', '#06b6d4', '#a855f7']

export const brandInitials = (name: string) =>
  name
    .replace(/[^\p{L}\p{N}\s&]/gu, '')
    .split(/\s+/)
    .filter((w) => w && w !== '&')
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('') || '?'
