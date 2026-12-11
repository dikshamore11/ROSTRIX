/** Form model + validation for creating and editing brands. */
import { BRAND_ID_RE } from '@/lib/brands'
import { settingsService } from '@/services/settingsService'
import type { Brand, BrandInput, BrandProcessRule, BrandStatus, OperatingSchedule } from '@/types/domain'

export interface BrandFormValues {
  name: string
  id: string
  description: string
  industry: string
  status: BrandStatus
  podId: string
  color: string
  schedule: OperatingSchedule
  minDailyCoverage: string
  processes: BrandProcessRule[]
}

export type BrandFormErrors = Partial<Record<keyof BrandFormValues, string>>

export function emptyBrandValues(nextId: string, color: string): BrandFormValues {
  // Default operating calendar for new brands (Settings → Roster → Working days).
  const standard = { days: settingsService.get().roster.workingDays, holidayPolicy: settingsService.get().roster.holidayPolicy }
  return {
    name: '',
    id: nextId,
    description: '',
    industry: '',
    status: 'onboarding',
    podId: '',
    color,
    schedule: { days: [...standard.days], holidayPolicy: standard.holidayPolicy },
    minDailyCoverage: '1',
    processes: [{ processId: 'proc-cs', minStaff: 1, schedule: null }],
  }
}

export function brandValuesFrom(b: Brand): BrandFormValues {
  return {
    name: b.name,
    id: b.id,
    description: b.description,
    industry: b.industry,
    status: b.status,
    podId: b.podId,
    color: b.color,
    schedule: { days: [...b.schedule.days], holidayPolicy: b.schedule.holidayPolicy },
    minDailyCoverage: String(b.minDailyCoverage),
    processes: b.processes.map((r) => ({ ...r, schedule: r.schedule && { ...r.schedule, days: [...r.schedule.days] } })),
  }
}

export function toBrandInput(v: BrandFormValues): BrandInput {
  return { ...v, minDailyCoverage: Number(v.minDailyCoverage) }
}

interface Context {
  isIdTaken: (id: string) => boolean
  isNameTaken: (name: string) => boolean
}

export const MAX_STAFF = 25

export function validateBrand(v: BrandFormValues, ctx: Context): BrandFormErrors {
  const e: BrandFormErrors = {}
  const name = v.name.trim()
  if (!name) e.name = 'Brand name is required.'
  else if (name.length < 2) e.name = 'Enter at least 2 characters.'
  else if (name.length > 40) e.name = 'Keep the name under 40 characters.'
  else if (ctx.isNameTaken(name)) e.name = 'Another brand already uses this name.'

  if (!v.id.trim()) e.id = 'Brand ID is required.'
  else if (!BRAND_ID_RE.test(v.id.trim())) e.id = 'Use the format BR-123.'
  else if (ctx.isIdTaken(v.id)) e.id = `${v.id.trim().toUpperCase()} is already used by another brand.`

  if (v.description.length > 280) e.description = 'Keep the description under 280 characters.'
  if (!v.industry) e.industry = 'Select an industry.'
  if (!v.podId) e.podId = 'Assign the brand to a pod.'
  if (v.schedule.days.length === 0) e.schedule = 'Select at least one operating day.'

  const min = Number(v.minDailyCoverage)
  if (!v.minDailyCoverage.trim()) e.minDailyCoverage = 'Minimum coverage is required.'
  else if (!Number.isInteger(min) || min < 1 || min > MAX_STAFF) e.minDailyCoverage = `Enter a whole number between 1 and ${MAX_STAFF}.`

  if (v.processes.length === 0) e.processes = 'Select at least one process.'
  else if (v.processes.some((r) => !Number.isInteger(r.minStaff) || r.minStaff < 1 || r.minStaff > MAX_STAFF)) {
    e.processes = `Minimum staff per process must be between 1 and ${MAX_STAFF}.`
  } else if (v.processes.some((r) => r.schedule && r.schedule.days.length === 0)) {
    e.processes = 'Process-specific calendars need at least one operating day.'
  }
  return e
}
