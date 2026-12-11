/**
 * Roster generation contract.
 *
 * The intelligent roster generator (next phase) plugs in here: it receives the
 * month's availability matrix, staffing demand and the entries managers have
 * locked, and returns roster entries. Nothing in this file optimises — the
 * only filler is `buildBaselineEntries`, a deterministic rotation used to seed
 * demo data so the prototype opens with a realistic roster.
 */
import { entryKey, monthDates } from '@/lib/roster'
import type { Brand, Employee, RosterEntry } from '@/types/domain'
import { parseIsoDate } from '@/utils/date'
import { processService } from './processService'
import { effectiveSchedule, isOperatingDay } from './operatingCalendar'
import { getAvailability, isSchedulable, type Availability } from './rosterAvailability'
import { schedulableOptions } from './rosterValidation'

/** One brand process needing `required` people on `date`. */
export interface DemandSlot {
  date: string
  brandId: string
  processId: string
  required: number
  /** True when the slot falls on a public holiday (holiday duty). */
  holiday: boolean
}

export interface RosterGenerationInput {
  month: string
  dates: string[]
  employees: Employee[]
  brands: Brand[]
  /** employeeId|date → availability (approved leave, weekly offs, holidays, status). */
  availability: Map<string, Availability>
  demand: DemandSlot[]
  /** Entries the generator must keep (manual edits). */
  locked: RosterEntry[]
}

export interface RosterGenerationResult {
  entries: RosterEntry[]
  unfilled: Array<DemandSlot & { shortfall: number }>
  notes: string[]
}

/** Implemented by the upcoming optimisation engine. */
export type RosterGenerator = (input: RosterGenerationInput) => RosterGenerationResult

/** Staffing demand for a month: every operating day of every tracked brand process. */
export function buildDemand(dates: string[], brands: Brand[], holidays: Set<string>): DemandSlot[] {
  const slots: DemandSlot[] = []
  for (const brand of brands) {
    if (brand.status === 'paused') continue
    for (const rule of brand.processes) {
      if (!processService.isActive(rule.processId) || rule.minStaff <= 0) continue
      const schedule = effectiveSchedule(brand, rule)
      for (const iso of dates) {
        if (isOperatingDay(schedule, parseIsoDate(iso))) {
          slots.push({ date: iso, brandId: brand.id, processId: rule.processId, required: rule.minStaff, holiday: holidays.has(iso) })
        }
      }
    }
  }
  return slots
}

export function buildAvailabilityMatrix(employees: Employee[], dates: string[]): Map<string, Availability> {
  const map = new Map<string, Availability>()
  for (const e of employees) for (const iso of dates) map.set(entryKey(e.id, iso), getAvailability(e, iso))
  return map
}

/** Everything a generator needs for `month`, built from live data. */
export function buildGenerationInput(month: string, employees: Employee[], brands: Brand[], locked: RosterEntry[], holidays: Set<string>): RosterGenerationInput {
  const dates = monthDates(month)
  return {
    month,
    dates,
    employees,
    brands,
    availability: buildAvailabilityMatrix(employees, dates),
    demand: buildDemand(dates, brands, holidays),
    locked,
  }
}

/** Deterministic pseudo-random [0,1) — stable demo gaps. */
function seeded(value: string): number {
  let h = 2166136261
  for (const ch of value) h = Math.imul(h ^ ch.charCodeAt(0), 16777619)
  return ((h >>> 0) % 10_000) / 10_000
}

/**
 * DEMO SEED ONLY — rotates each employee through their mapped brand processes
 * on days they are available and the process operates (≈4% left unassigned so
 * the prototype shows open shifts). Not an optimiser.
 */
export function buildBaselineEntries(month: string, employees: Employee[], brands: Brand[], timestamp: string): RosterEntry[] {
  const ctx = { brands: new Map(brands.map((b) => [b.id, b])) }
  const entries: RosterEntry[] = []
  for (const employee of employees) {
    if (employee.status === 'inactive') continue
    for (const iso of monthDates(month)) {
      const availability = getAvailability(employee, iso)
      if (!isSchedulable(availability)) continue
      if (seeded(`${employee.id}:${iso}`) < 0.04) continue
      const options = schedulableOptions(employee, iso, ctx).flatMap((o) => o.processes.filter((p) => p.operating).map((p) => ({ brandId: o.brand.id, processId: p.processId })))
      if (options.length === 0) continue
      const pick = options[parseIsoDate(iso).getDate() % options.length]
      entries.push({ employeeId: employee.id, date: iso, kind: 'shift', brandId: pick.brandId, processId: pick.processId, shift: employee.shift, source: 'seed', updatedAt: timestamp })
    }
  }
  return entries
}
