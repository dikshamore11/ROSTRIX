/**
 * Saved monthly rosters (prototype, persisted to localStorage).
 *
 * One `RosterMonth` per yyyy-mm holds at most one entry per employee per day,
 * so duplicate assignments are impossible. `getEntry` feeds
 * `rosterService.getRosterDay`, so a saved roster is reflected in employee
 * profiles, pod availability and coverage straight away. Editing happens on
 * an in-memory draft in the roster page; only `saveMonth` persists.
 */
import { CURRENT_APPROVER } from '@/lib/leaves'
import { entryKey, MONTH_KEY_RE, monthDates, shiftMonthKey, currentMonthKey } from '@/lib/roster'
import type { Brand, Employee, RosterEntry, RosterMonth } from '@/types/domain'
import { addDays, parseIsoDate, toIsoDate } from '@/utils/date'
import { brandService } from './brandService'
import { employeeService } from './employeeService'
import { createPersistentStore } from './persistentStore'
import { repairMonthRecords } from './rosterIntegrity'
import { getAvailability } from './rosterAvailability'
import { buildBaselineEntries } from './rosterEngine'
import { hasErrors, validateEntry, validateRoster, type RosterViolation } from './rosterValidation'

export type RosterPlans = Record<string, RosterMonth>

const ENTRY_KINDS = ['shift', 'weekly_off', 'holiday']

function isPlans(value: unknown): value is RosterPlans {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  return Object.entries(value as Record<string, unknown>).every(([key, m]) => {
    if (!MONTH_KEY_RE.test(key) || !m || typeof m !== 'object') return false
    const month = m as Partial<RosterMonth>
    return (
      month.month === key &&
      Array.isArray(month.entries) &&
      month.entries.every((e) => e && typeof e.employeeId === 'string' && typeof e.date === 'string' && ENTRY_KINDS.includes(e.kind))
    )
  })
}

function buildSeed(): RosterPlans {
  const now = new Date().toISOString()
  const employees = employeeService.list()
  const brands = brandService.list()
  const current = currentMonthKey()
  const plans: RosterPlans = {}
  for (const month of [shiftMonthKey(current, -1), current]) {
    plans[month] = { month, entries: buildBaselineEntries(month, employees, brands, now), savedAt: now, savedBy: CURRENT_APPROVER, revision: 1 }
  }
  return plans
}

const store = createPersistentStore<RosterPlans>('rostrix:roster:v1', buildSeed, isPlans, (plans) => repairMonthRecords('roster', plans))

/* Lookup index (rebuilt only when the store snapshot changes). */
let indexed: RosterPlans | null = null
let index = new Map<string, RosterEntry>()
function getIndex() {
  const plans = store.get()
  if (plans !== indexed) {
    index = new Map(Object.values(plans).flatMap((m) => m.entries.map((e) => [entryKey(e.employeeId, e.date), e] as const)))
    indexed = plans
  }
  return index
}

/** One entry per employee/date (last wins), restricted to the month, sorted. */
export function normaliseEntries(month: string, entries: RosterEntry[]): RosterEntry[] {
  const map = new Map<string, RosterEntry>()
  for (const e of entries) if (e.date.startsWith(`${month}-`)) map.set(entryKey(e.employeeId, e.date), e)
  return [...map.values()].sort((a, b) => a.employeeId.localeCompare(b.employeeId) || a.date.localeCompare(b.date))
}

export class RosterError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'RosterError'
  }
}

/**
 * Raised when the month was saved somewhere else (usually another browser
 * tab) after the caller started editing, so saving would overwrite it.
 */
/**
 * Raised by `saveMonth` when the roster breaks a hard rule (approved leave,
 * weekly off, overlapping shifts, closed brand day, unmapped process, …).
 * The data layer re-validates every publish, whatever the UI checked.
 */
export class RosterValidationError extends RosterError {
  readonly violations: RosterViolation[]
  constructor(violations: RosterViolation[]) {
    const first = violations[0]
    super(
      `Roster not published: ${violations.length} entr${violations.length === 1 ? 'y breaks' : 'ies break'} a roster rule${first ? ` — ${first.message}` : ''}`,
    )
    this.name = 'RosterValidationError'
    this.violations = violations
  }
}

export class RosterConflictError extends RosterError {
  readonly currentRevision: number | null
  constructor(message: string, currentRevision: number | null) {
    super(message)
    this.name = 'RosterConflictError'
    this.currentRevision = currentRevision
  }
}

export interface SaveOptions {
  /** Revision the edits were based on (`null` = month not saved yet). Omit to overwrite unconditionally. */
  expectedRevision?: number | null
}

export interface CopyResult {
  entries: RosterEntry[]
  copied: number
  /** Source entries that would be invalid on the target date (leave, weekly off, closed brand…). */
  skipped: number
  /** Target days already planned that were kept (fill mode). */
  kept: number
}

/**
 * Same-weekday copy: each target day takes the entry from 4 (or 5) weeks
 * earlier, so weekday patterns line up. Entries that would break a rule on
 * the target date are skipped and stay unassigned.
 */
export function copyFromMonth(
  targetMonth: string,
  source: RosterEntry[],
  current: RosterEntry[],
  employees: Employee[],
  brands: Brand[],
  mode: 'replace' | 'fill',
): CopyResult {
  const sourceMap = new Map(source.map((e) => [entryKey(e.employeeId, e.date), e]))
  const people = new Map(employees.map((e) => [e.id, e]))
  const ctx = { brands: new Map(brands.map((b) => [b.id, b])) }
  const result = new Map<string, RosterEntry>(mode === 'fill' ? current.map((e) => [entryKey(e.employeeId, e.date), e]) : [])
  const now = new Date().toISOString()
  let copied = 0
  let skipped = 0
  let kept = 0

  for (const iso of monthDates(targetMonth)) {
    const date = parseIsoDate(iso)
    const from = toIsoDate(addDays(date, date.getDate() <= 28 ? -28 : -35))
    for (const employee of employees) {
      const src = sourceMap.get(entryKey(employee.id, from))
      if (!src) continue
      const key = entryKey(employee.id, iso)
      if (result.has(key)) {
        kept++
        continue
      }
      const next: RosterEntry = { ...src, date: iso, source: 'copied', updatedAt: now }
      const issues = validateEntry(next, people.get(employee.id), getAvailability(employee, iso), ctx)
      if (hasErrors(issues) || issues.some((i) => i.code === 'redundant_off')) {
        skipped++
        continue
      }
      result.set(key, next)
      copied++
    }
  }
  return { entries: normaliseEntries(targetMonth, [...result.values()]), copied, skipped, kept }
}

export const rosterPlanService = {
  list: (): RosterPlans => store.get(),
  subscribe: store.subscribe,

  getMonth: (month: string): RosterMonth | undefined => store.get()[month],

  /** Saved entry for an employee/day (any month). */
  getEntry: (employeeId: string, iso: string): RosterEntry | undefined => getIndex().get(entryKey(employeeId, iso)),

  /**
   * Persists a month's roster (replacing the previous save). With
   * `expectedRevision`, refuses to overwrite a newer save (RosterConflictError).
   */
  saveMonth(month: string, entries: RosterEntry[], options: SaveOptions = {}): RosterMonth {
    if (!MONTH_KEY_RE.test(month)) throw new RosterError(`Invalid month ${month}.`)
    const prev = store.get()[month]
    const current = prev?.revision ?? null
    if (options.expectedRevision !== undefined && options.expectedRevision !== current) {
      throw new RosterConflictError(
        current === null
          ? 'This month’s roster was removed in another tab while you were editing.'
          : `This roster was saved elsewhere (revision ${current}) while you were editing revision ${options.expectedRevision ?? 'none'}.`,
        current,
      )
    }
    const normalised = normaliseEntries(month, entries)
    // Complete validation against live employees, brands, leave and the neighbouring months — never trust the caller.
    const plans = store.get()
    const before = monthDates(shiftMonthKey(month, -1)).at(-1)
    const after = monthDates(shiftMonthKey(month, 1))[0]
    const adjacent = [
      ...(plans[shiftMonthKey(month, -1)]?.entries ?? []).filter((e) => e.date === before),
      ...(plans[shiftMonthKey(month, 1)]?.entries ?? []).filter((e) => e.date === after),
    ]
    const brands = new Map(brandService.list().map((b) => [b.id, b]))
    const violations = validateRoster(month, normalised, employeeService.list(), { brands }, { adjacent })
    if (violations.length) throw new RosterValidationError(violations)
    const record: RosterMonth = {
      month,
      entries: normalised,
      savedAt: new Date().toISOString(),
      savedBy: CURRENT_APPROVER,
      revision: (prev?.revision ?? 0) + 1,
    }
    store.set({ ...store.get(), [month]: record })
    return record
  },

  /** Removes an employee from every saved roster (employee deleted). */
  removeForEmployee(employeeId: string): number {
    let removed = 0
    const next: RosterPlans = {}
    for (const [month, record] of Object.entries(store.get())) {
      const entries = record.entries.filter((e) => e.employeeId !== employeeId)
      removed += record.entries.length - entries.length
      next[month] = entries.length === record.entries.length ? record : { ...record, entries }
    }
    if (removed) store.set(next)
    return removed
  },

  /** Saved shifts for an employee from `fromIso` onwards. */
  upcomingShifts: (employeeId: string, fromIso: string) =>
    Object.values(store.get())
      .flatMap((m) => m.entries)
      .filter((e) => e.employeeId === employeeId && e.kind === 'shift' && e.date >= fromIso).length,

  reset: () => store.reset(),
}
