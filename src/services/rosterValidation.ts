/**
 * Roster validation — checks a roster entry against the real employee,
 * brand, process and pod relationships, the brand/process operating
 * calendars and the employee's availability.
 *
 * `error` issues block saving an edit and count as scheduling conflicts when
 * they appear on saved data (e.g. leave approved after the roster was made).
 * `warning` issues are informational. Issues carry a `hint` — a suggested
 * resolution shown beside the conflict while editing.
 */
import { processesFor } from '@/lib/assignments'
import { SHIFT_IDS, SHIFTS, shiftsOverlapAcrossDays } from '@/lib/workforce'
import type { Brand, Employee, RosterEntry, ShiftId } from '@/types/domain'
import { addDays, formatShortDate, parseIsoDate, toIsoDate } from '@/utils/date'
import { processService } from './processService'
import { effectiveSchedule, isOperatingDay } from './operatingCalendar'
import { AVAILABILITY_LABEL, getAvailability, type Availability } from './rosterAvailability'

export type IssueLevel = 'error' | 'warning'

export type IssueCode =
  | 'employee_missing'
  | 'unavailable'
  | 'leave'
  | 'weekly_off'
  | 'brand_missing'
  | 'brand_paused'
  | 'process_missing'
  | 'process_inactive'
  | 'not_mapped'
  | 'not_operating'
  | 'holiday_closed'
  | 'holiday_duty'
  | 'cross_pod'
  | 'redundant_off'
  | 'overlap'
  /** Warning on the earlier of two overlapping shifts (the later one carries the error). */
  | 'overlap_next'
  | 'duplicate'
  | 'shift_mismatch'
  /** Warning: an edit leaves a brand process below its minimum staffing. */
  | 'coverage_shortage'

export interface RosterIssue {
  level: IssueLevel
  code: IssueCode
  message: string
  /** Suggested resolution. */
  hint?: string
}

export interface ValidationContext {
  brands: Map<string, Brand>
}

const processName = (id: string) => processService.getById(id)?.name ?? id

/** Brands → processes the employee may be scheduled on that day (mapped, running, operating). */
export function schedulableOptions(employee: Employee, iso: string, ctx: ValidationContext) {
  const date = parseIsoDate(iso)
  return employee.assignments.flatMap((a) => {
    const brand = ctx.brands.get(a.brandId)
    if (!brand) return []
    const processes = a.processIds.flatMap((pid) => {
      const rule = brand.processes.find((r) => r.processId === pid)
      if (!rule) return []
      const operating = brand.status !== 'paused' && processService.isActive(pid) && isOperatingDay(effectiveSchedule(brand, rule), date)
      return [{ processId: pid, operating, minStaff: rule.minStaff }]
    })
    return processes.length ? [{ brand, processes }] : []
  })
}

export function validateEntry(entry: Pick<RosterEntry, 'kind' | 'brandId' | 'processId' | 'date' | 'shift'>, employee: Employee | undefined, availability: Availability, ctx: ValidationContext): RosterIssue[] {
  if (!employee) return [{ level: 'error', code: 'employee_missing', message: 'Employee no longer exists.', hint: 'Remove this entry.' }]
  const issues: RosterIssue[] = []
  const when = formatShortDate(entry.date)

  if (entry.kind !== 'shift') {
    if (availability.status !== 'available' && availability.status !== 'holiday') {
      issues.push({
        level: 'warning',
        code: 'redundant_off',
        message: `Already unavailable on ${when} (${availability.label ?? AVAILABILITY_LABEL[availability.status]}).`,
        hint: 'The entry has no effect — you can remove it.',
      })
    }
    return issues
  }

  // Availability — never schedule during approved leave or weekly off.
  const reassign = 'Remove the shift or give it to an available colleague.'
  if (availability.status === 'leave')
    issues.push({ level: 'error', code: 'leave', message: `${employee.name} is on approved leave (${availability.label}) on ${when}.`, hint: reassign })
  else if (availability.status === 'weekly_off')
    issues.push({ level: 'error', code: 'weekly_off', message: `${when} is ${employee.name}'s weekly off.`, hint: `${reassign} To work this weekday regularly, change the weekly off in their profile.` })
  else if (availability.status === 'inactive') issues.push({ level: 'error', code: 'unavailable', message: `${employee.name} is inactive and can't be scheduled.`, hint: reassign })
  else if (availability.status === 'not_joined')
    issues.push({ level: 'error', code: 'unavailable', message: `${employee.name} hasn't joined yet on ${when}.`, hint: `${reassign} They join on ${employee.joiningDate}.` })

  // Brand → process relationships.
  const brand = entry.brandId ? ctx.brands.get(entry.brandId) : undefined
  if (!brand) {
    issues.push({ level: 'error', code: 'brand_missing', message: entry.brandId ? `Brand ${entry.brandId} no longer exists.` : 'Select a brand.', hint: entry.brandId ? 'Remove the shift or reassign it to an existing brand.' : undefined })
    return issues
  }
  if (brand.status === 'paused')
    issues.push({ level: 'error', code: 'brand_paused', message: `${brand.name} is paused — no shifts can be scheduled.`, hint: 'Assign another brand, remove the shift, or resume the brand.' })

  const rule = entry.processId ? brand.processes.find((r) => r.processId === entry.processId) : undefined
  if (!entry.processId || !rule) {
    issues.push({
      level: 'error',
      code: 'process_missing',
      message: entry.processId ? `${brand.name} no longer runs ${processName(entry.processId)}.` : 'Select a process.',
      hint: entry.processId ? `Choose a process ${brand.name} runs, or remove the shift.` : undefined,
    })
    return issues
  }
  if (!processService.isActive(rule.processId))
    issues.push({ level: 'error', code: 'process_inactive', message: `${processName(rule.processId)} is inactive.`, hint: 'Choose an active process, or reactivate it in Processes.' })
  if (!processesFor(employee, brand.id).includes(rule.processId)) {
    issues.push({
      level: 'error',
      code: 'not_mapped',
      message: `${employee.name} isn't assigned to ${brand.name} · ${processName(rule.processId)} in their profile.`,
      hint: 'Choose a brand process they are mapped to, or add this one to their assignments first.',
    })
  }

  // Operating calendar.
  const schedule = effectiveSchedule(brand, rule)
  const date = parseIsoDate(entry.date)
  if (availability.holiday && schedule.holidayPolicy === 'closed') {
    issues.push({
      level: 'error',
      code: 'holiday_closed',
      message: `${brand.name} · ${processName(rule.processId)} is closed on public holidays (${availability.holiday}).`,
      hint: 'Choose a process that runs on holidays, or mark the day as a holiday.',
    })
  } else if (!isOperatingDay(schedule, date)) {
    issues.push({
      level: 'error',
      code: 'not_operating',
      message: `${brand.name} · ${processName(rule.processId)} doesn't operate on ${date.toLocaleDateString('en-IN', { weekday: 'long' })}s.`,
      hint: 'Choose a process that operates on this day, or move the shift to an operating day.',
    })
  } else if (availability.holiday) {
    issues.push({ level: 'warning', code: 'holiday_duty', message: `Holiday duty on ${availability.holiday}.` })
  }

  if (brand.podId !== employee.podId) issues.push({ level: 'warning', code: 'cross_pod', message: `${brand.name} belongs to another pod — cross-pod support.` })
  if (entry.shift && entry.shift !== employee.shift) {
    issues.push({
      level: 'warning',
      code: 'shift_mismatch',
      message: `${SHIFTS[entry.shift].label} shift — ${employee.name}'s usual shift is ${SHIFTS[employee.shift].label} (${SHIFTS[employee.shift].hours}).`,
      hint: 'Allowed, but check they can work these hours.',
    })
  }
  return issues
}

export const hasErrors = (issues: RosterIssue[]) => issues.some((i) => i.level === 'error')

/* ---------------------------- Whole-roster checks --------------------------- */

/** An entry that breaks a hard rule — a genuine error that blocks publishing. */
export interface RosterViolation {
  entry: RosterEntry
  employee?: Employee
  code: IssueCode
  message: string
  hint?: string
}

export interface RosterValidationOptions {
  /** Published shifts of the neighbouring months (overlap checks across the month boundary). */
  adjacent?: RosterEntry[]
  /** Availability lookup (defaults to live data); pass a cached one in hot paths. */
  availability?: (employee: Employee, iso: string) => Availability
}

const shiftKey = (employeeId: string, iso: string) => `${employeeId}|${iso}`
const neighbour = (iso: string, delta: number) => toIsoDate(addDays(parseIsoDate(iso), delta))

/** Shifts that overlap neither the previous day's shift nor the next day's. */
export const compatibleShifts = (prev?: ShiftId, next?: ShiftId): ShiftId[] =>
  SHIFT_IDS.filter((s) => !(prev && shiftsOverlapAcrossDays(prev, s)) && !(next && shiftsOverlapAcrossDays(s, next)))

/** Suggested fix for a shift that clashes with the shift on the day before and/or after. */
export function overlapHint(prev?: ShiftId, next?: ShiftId): string {
  const ok = compatibleShifts(prev, next)
  return ok.length
    ? `Change it to a ${ok.map((s) => `${SHIFTS[s].label} (${SHIFTS[s].hours})`).join(' or ')} shift, or remove one of the two shifts.`
    : 'Remove one of the two shifts.'
}

export interface ShiftOverlap {
  /** The later shift — the one that starts before the earlier one ends. */
  entry: RosterEntry
  /** The earlier shift (may belong to the previous month). */
  earlier: RosterEntry
  employee: Employee
  message: string
  hint: string
}

/**
 * Overlapping shifts on consecutive days (e.g. a night shift followed by a
 * morning shift). `shifts` are the month's valid shifts; `adjacent` adds the
 * neighbouring months' shifts so overlaps across the month boundary count.
 * Shared by live editing (roster grid / assignment editor) and publishing.
 */
export function findShiftOverlaps(month: string, shifts: RosterEntry[], people: Map<string, Employee>, adjacent: RosterEntry[] = []): ShiftOverlap[] {
  const own = new Map(shifts.filter((e) => e.kind === 'shift').map((e) => [shiftKey(e.employeeId, e.date), e]))
  const outside = new Map(adjacent.filter((e) => e.kind === 'shift' && !e.date.startsWith(`${month}-`)).map((e) => [shiftKey(e.employeeId, e.date), e]))
  const shiftOf = (e: RosterEntry, employee: Employee) => e.shift ?? employee.shift
  const overlaps: ShiftOverlap[] = []
  const at = (employeeId: string, iso: string) => own.get(shiftKey(employeeId, iso)) ?? outside.get(shiftKey(employeeId, iso))
  /** `fix` is the shift the hint suggests changing (this month's one). */
  const add = (employee: Employee, earlier: RosterEntry, later: RosterEntry, fix: RosterEntry) => {
    const [a, b] = [shiftOf(earlier, employee), shiftOf(later, employee)]
    const before = at(employee.id, neighbour(fix.date, -1))
    const after = at(employee.id, neighbour(fix.date, 1))
    overlaps.push({
      entry: later,
      earlier,
      employee,
      message: `${employee.name}'s ${SHIFTS[a].label} shift on ${formatShortDate(earlier.date)} (${SHIFTS[a].hours}) overlaps the ${SHIFTS[b].label} shift on ${formatShortDate(later.date)} (${SHIFTS[b].hours}).`,
      hint: overlapHint(before && shiftOf(before, employee), after && shiftOf(after, employee)),
    })
  }
  for (const entry of own.values()) {
    const employee = people.get(entry.employeeId)
    if (!employee) continue
    const prevKey = shiftKey(entry.employeeId, neighbour(entry.date, -1))
    const prev = own.get(prevKey) ?? outside.get(prevKey)
    if (prev && shiftsOverlapAcrossDays(shiftOf(prev, employee), shiftOf(entry, employee))) {
      add(employee, prev, entry, entry)
      continue
    }
    const next = outside.get(shiftKey(entry.employeeId, neighbour(entry.date, 1)))
    if (next && shiftsOverlapAcrossDays(shiftOf(entry, employee), shiftOf(next, employee))) add(employee, entry, next, entry)
  }
  return overlaps
}

/**
 * Validates a complete month roster: every entry's own hard rules
 * (`validateEntry`) plus the rules that span entries — one entry per
 * employee per day, and no shift that overlaps the shift on the neighbouring
 * day (including published shifts of the adjacent months). Only errors are
 * returned; warnings never block publishing. Entries outside `month` are ignored.
 */
export function validateRoster(month: string, entries: RosterEntry[], employees: Employee[], ctx: ValidationContext, options: RosterValidationOptions = {}): RosterViolation[] {
  const people = new Map(employees.map((e) => [e.id, e]))
  const availability = options.availability ?? ((e: Employee, iso: string) => getAvailability(e, iso))
  const violations: RosterViolation[] = []
  const seen = new Set<string>()
  const validShifts = new Map<string, RosterEntry>()

  for (const entry of entries) {
    if (!entry.date.startsWith(`${month}-`)) continue
    const employee = people.get(entry.employeeId)
    const key = shiftKey(entry.employeeId, entry.date)
    if (seen.has(key)) {
      violations.push({
        entry,
        employee,
        code: 'duplicate',
        message: `${employee?.name ?? entry.employeeId} has more than one entry on ${formatShortDate(entry.date)}.`,
        hint: 'Keep one entry for the day and remove the other.',
      })
      continue
    }
    seen.add(key)
    if (!employee) {
      violations.push({ entry, code: 'employee_missing', message: `Entry for deleted employee ${entry.employeeId}.`, hint: 'Remove this entry.' })
      continue
    }
    const error = validateEntry(entry, employee, availability(employee, entry.date), ctx).find((i) => i.level === 'error')
    if (error) violations.push({ entry, employee, code: error.code, message: error.message, hint: error.hint })
    else if (entry.kind === 'shift') validShifts.set(key, entry)
  }

  for (const o of findShiftOverlaps(month, [...validShifts.values()], people, options.adjacent)) {
    // An overlap with next month's first shift is reported on this month's (earlier) shift.
    const entry = o.entry.date.startsWith(`${month}-`) ? o.entry : o.earlier
    violations.push({ entry, employee: o.employee, code: 'overlap', message: o.message, hint: o.hint })
  }
  return violations.sort((a, b) => a.entry.date.localeCompare(b.entry.date) || a.entry.employeeId.localeCompare(b.entry.employeeId))
}
