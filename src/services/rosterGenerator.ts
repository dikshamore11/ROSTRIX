/**
 * Intelligent monthly roster generator — a deterministic, constraint-based
 * scheduler (no randomness, no machine learning). Same data in → same roster out.
 *
 * Model
 *   • Demand: every operating day of every in-scope brand process needs
 *     `minStaff` people (`buildDemand`, which already applies brand/process
 *     calendars, paused brands, inactive processes and holiday policies).
 *   • Supply: an employee can fill a slot only if they are mapped to that
 *     brand process in their profile, are schedulable that day (not on
 *     approved leave, weekly off, inactive or not yet joined), are not already
 *     committed that day (one entry per employee per day) and their shift does
 *     not overlap a shift on the neighbouring day. Cross-pod support is
 *     optional.
 *
 * Hard constraints (never violated): the eligibility rules above, and no slot
 * gets more people than it requires (except the brand minimum and the opt-in
 * buffer passes, which are reported separately).
 *
 * Algorithm, day by day (days are independent under these constraints, so the
 * month is solved as a sequence of daily assignment problems):
 *   1. Locked entries are fixed first: manager-marked offs/holidays, valid
 *      entries outside the selected scope and, optionally, manual assignments.
 *      Every existing entry is validated globally; invalid ones (and kept
 *      shifts that overlap) are removed with a recorded reason.
 *   2. Greedy construction in rounds: slots are ordered by scarcity (spare
 *      eligible people − open positions), then process priority; each round
 *      gives every open slot its best-scoring candidate, so scarce slots are
 *      served first and no slot is starved while another is filled twice.
 *      The score encodes the soft preferences: workload balance, continuity
 *      with the previous worked day, keeping the published assignment,
 *      primary skill / primary brand, home pod, and keeping flexible people
 *      free for slots only they can fill.
 *   3. Augmenting-path repair: for every slot still short, a breadth-first
 *      search looks for a chain of reassignments (A moves to the short slot,
 *      B replaces A, … a free person replaces the last one). This is the
 *      bipartite-matching augmentation step, so when it finds no path the
 *      day's coverage is provably the maximum possible given the locked entries.
 *   4. Brand minimum: brands whose distinct people on duty are below
 *      `minDailyCoverage` get extra eligible free people.
 *   5. Optional buffer: remaining free, eligible people are added to the
 *      least-covered slots as backup staff.
 */
import { processesFor } from '@/lib/assignments'
import { PROCESS_PRIORITY } from '@/lib/processes'
import { entryKey, MONTH_KEY_RE, monthDates, currentMonthKey } from '@/lib/roster'
import { shiftsOverlapAcrossDays } from '@/lib/workforce'
import type { Brand, Employee, Process, RosterEntry, ShiftId } from '@/types/domain'
import { addDays, formatShortDate, parseIsoDate, toIsoDate } from '@/utils/date'
import { findHoliday } from './catalogService'
import { buildDemand, type DemandSlot } from './rosterEngine'
import { getAvailability, isSchedulable, type Availability } from './rosterAvailability'
import { validateEntry } from './rosterValidation'

/* --------------------------------- Config --------------------------------- */

/** Empty list = no restriction. */
export interface GeneratorScope {
  podIds: string[]
  brandIds: string[]
  processIds: string[]
}

export interface GeneratorOptions {
  /** Keep manual assignments (published or edited in the draft) instead of replacing them. */
  keepManual: boolean
  /** Allow employees to support brands owned by another pod (if mapped to them). */
  allowCrossPod: boolean
  /** After minimums are met, add remaining free people as buffer staff. */
  useSpareCapacity: boolean
}

export interface GeneratorConfig extends GeneratorScope, GeneratorOptions {
  /** yyyy-mm */
  month: string
}

export const DEFAULT_GENERATOR_OPTIONS: GeneratorOptions = { keepManual: true, allowCrossPod: true, useSpareCapacity: false }

export const defaultGeneratorConfig = (month: string): GeneratorConfig => ({ month, podIds: [], brandIds: [], processIds: [], ...DEFAULT_GENERATOR_OPTIONS })

export interface GeneratorData {
  employees: Employee[]
  brands: Brand[]
  processes: Process[]
  /** Published roster entries for the month (the baseline being replaced). */
  published: RosterEntry[]
  /** Entries of an earlier draft; its manual edits are kept when `keepManual` is on. */
  previousDraft?: RosterEntry[]
  /**
   * Published shifts of the neighbouring months (only the day before the 1st
   * and the day after the last day matter), so a night shift on the last day
   * of the previous month still blocks an overlapping shift on the 1st.
   */
  adjacent?: RosterEntry[]
}

export class GeneratorError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'GeneratorError'
  }
}

/* ---------------------------------- Scope --------------------------------- */

const within = (list: string[], id: string) => list.length === 0 || list.includes(id)

/** Brands in scope (paused brands never have demand). */
export const scopeBrands = (brands: Brand[], scope: GeneratorScope) =>
  brands.filter((b) => b.status !== 'paused' && within(scope.brandIds, b.id) && within(scope.podIds, b.podId))

export function isSlotInScope(scope: GeneratorScope, brand: Brand | undefined, processId: string | undefined): boolean {
  return (
    !!brand &&
    !!processId &&
    brand.status !== 'paused' &&
    within(scope.brandIds, brand.id) &&
    within(scope.podIds, brand.podId) &&
    within(scope.processIds, processId)
  )
}

/**
 * True when a run with this scope is responsible for an existing shift: its
 * slot is in scope, or it is a stale shift on a paused or deleted brand that
 * the run would otherwise cover. Such shifts can never be valid, so a run
 * that owns them removes them (with a reason) instead of keeping them as
 * untouchable out-of-scope entries that would block publishing.
 */
export function ownsShift(scope: GeneratorScope, brand: Brand | undefined, processId: string | undefined): boolean {
  if (!processId || !within(scope.processIds, processId)) return false
  if (!brand) return scope.podIds.length === 0 && scope.brandIds.length === 0
  return within(scope.brandIds, brand.id) && within(scope.podIds, brand.podId)
}

/** Brands restricted to their in-scope processes (for scoped coverage). */
export const scopedBrandRules = (brands: Brand[], scope: GeneratorScope): Brand[] =>
  scopeBrands(brands, scope).map((b) => ({ ...b, processes: b.processes.filter((r) => within(scope.processIds, r.processId)) }))

export const monthHolidays = (dates: string[]) => new Set(dates.filter((d) => findHoliday(d)))

/** Every in-scope demand slot of the month. */
export function scopedDemand(month: string, brands: Brand[], scope: GeneratorScope): DemandSlot[] {
  const dates = monthDates(month)
  return buildDemand(dates, scopeBrands(brands, scope), monthHolidays(dates)).filter((s) => within(scope.processIds, s.processId))
}

/** Hard eligibility rule between an employee and a brand process (calendar/availability checked separately). */
export const canStaff = (employee: Employee, brand: Brand, processId: string, allowCrossPod: boolean) =>
  employee.status !== 'inactive' && processesFor(employee, brand.id).includes(processId) && (allowCrossPod || employee.podId === brand.podId)

/** Active employees who can staff at least one in-scope brand process. */
export function scopeCandidates(employees: Employee[], brands: Brand[], config: GeneratorScope & Pick<GeneratorOptions, 'allowCrossPod'>): Employee[] {
  const rules = scopedBrandRules(brands, config)
  return employees.filter((e) => e.status !== 'inactive' && rules.some((b) => b.processes.some((r) => canStaff(e, b, r.processId, config.allowCrossPod))))
}

/** Employees the scope is about: members of the selected pods (or everyone), plus anyone who can staff an in-scope slot. */
export function scopeEmployees(employees: Employee[], brands: Brand[], config: GeneratorScope & Pick<GeneratorOptions, 'allowCrossPod'>): Employee[] {
  const candidates = new Set(scopeCandidates(employees, brands, config).map((e) => e.id))
  const podScoped = config.podIds.length > 0 || config.brandIds.length > 0 || config.processIds.length > 0
  return employees.filter((e) => candidates.has(e.id) || (e.status !== 'inactive' && (podScoped ? config.podIds.includes(e.podId) : true)))
}

/* -------------------------------- Pre-flight ------------------------------- */

export interface Preflight {
  demand: DemandSlot[]
  /** Σ required people over all in-scope slots. */
  required: number
  brandProcesses: number
  operatingDays: number
  candidates: Employee[]
  /** Candidate-days on which the candidate is schedulable. */
  availableDays: number
  /** Brand processes with demand that nobody eligible can staff. */
  unstaffable: Array<{ brandId: string; processId: string; reason: 'nobody_mapped' | 'other_pods_only' }>
  /** Days on which the required headcount exceeds the eligible people available that day. */
  shortDays: Array<{ date: string; required: number; available: number }>
  errors: string[]
  warnings: string[]
}

/**
 * Checks a configuration before generating and explains, in plain words, why
 * scheduling would be impossible (errors) or only partly possible (warnings).
 */
export function preflight(config: GeneratorConfig, data: Pick<GeneratorData, 'employees' | 'brands'> & { processes?: Process[] }): Preflight {
  const errors: string[] = []
  const warnings: string[] = []
  const unstaffable: Preflight['unstaffable'] = []
  const shortDays: Preflight['shortDays'] = []
  if (!MONTH_KEY_RE.test(config.month)) {
    return {
      demand: [],
      required: 0,
      brandProcesses: 0,
      operatingDays: 0,
      candidates: [],
      availableDays: 0,
      unstaffable,
      shortDays,
      errors: ['Choose a valid month.'],
      warnings,
    }
  }
  const rules = scopedBrandRules(data.brands, config)
  const brandProcesses = rules.reduce((s, b) => s + b.processes.length, 0)
  const demand = scopedDemand(config.month, data.brands, config)
  const required = demand.reduce((s, d) => s + d.required, 0)
  const candidates = scopeCandidates(data.employees, data.brands, config)
  const dates = monthDates(config.month)
  const availableByDate = new Map<string, number>()
  let availableDays = 0
  for (const e of candidates) {
    for (const d of dates) {
      if (!isSchedulable(getAvailability(e, d))) continue
      availableDays++
      availableByDate.set(d, (availableByDate.get(d) ?? 0) + 1)
    }
  }

  if (data.brands.length === 0) errors.push('No brands exist yet — add brands and their processes first.')
  else if (rules.length === 0) errors.push('No active brand matches this selection (paused brands are never scheduled).')
  else if (brandProcesses === 0) errors.push('The selected brands don’t run any of the selected processes.')
  else if (demand.length === 0) errors.push('None of the selected brand processes operate in this month, or they have no minimum staffing.')
  if (errors.length === 0 && candidates.length === 0) {
    errors.push(
      config.allowCrossPod
        ? 'No active employee is mapped to the selected brand processes. Map employees to these brands in their profiles.'
        : 'No employee in the owning pods is mapped to these brand processes. Enable cross-pod support or update employee mappings.',
    )
  }
  if (errors.length === 0 && availableDays === 0) {
    errors.push(
      `All ${candidates.length} eligible employee${candidates.length === 1 ? ' is' : 's are'} unavailable for the whole month (approved leave, weekly offs, joining date or inactive status). Nobody can be scheduled.`,
    )
  }
  if (config.month < currentMonthKey()) warnings.push('This month is in the past — publishing will rewrite historical rosters.')

  if (errors.length === 0) {
    // Brand processes nobody can staff (their demand will stay unfilled).
    const processName = new Map((data.processes ?? []).map((p) => [p.id, p.name]))
    const brandById = new Map(rules.map((b) => [b.id, b]))
    const seen = new Set<string>()
    const unstaffableLabels: string[] = []
    const crossPodLabels: string[] = []
    for (const slot of demand) {
      const key = `${slot.brandId}|${slot.processId}`
      if (seen.has(key)) continue
      seen.add(key)
      const brand = brandById.get(slot.brandId)
      if (!brand || candidates.some((e) => canStaff(e, brand, slot.processId, config.allowCrossPod))) continue
      const label = `${brand.name} · ${processName.get(slot.processId) ?? slot.processId}`
      if (!config.allowCrossPod && data.employees.some((e) => canStaff(e, brand, slot.processId, true))) {
        unstaffable.push({ brandId: brand.id, processId: slot.processId, reason: 'other_pods_only' })
        crossPodLabels.push(label)
      } else {
        unstaffable.push({ brandId: brand.id, processId: slot.processId, reason: 'nobody_mapped' })
        unstaffableLabels.push(label)
      }
    }
    const list = (labels: string[]) => (labels.length > 3 ? `${labels.slice(0, 3).join(', ')} and ${labels.length - 3} more` : labels.join(', '))
    if (unstaffableLabels.length) {
      warnings.push(`Nobody active is mapped to ${list(unstaffableLabels)} — these will stay unstaffed. Map employees to them in their profiles.`)
    }
    if (crossPodLabels.length) {
      warnings.push(`${list(crossPodLabels)} can only be staffed by people from other pods — turn on cross-pod support to cover them.`)
    }

    // Days where even every available eligible person couldn't meet the headcount.
    const requiredByDate = new Map<string, number>()
    for (const slot of demand) requiredByDate.set(slot.date, (requiredByDate.get(slot.date) ?? 0) + slot.required)
    for (const [date, need] of requiredByDate) {
      const available = availableByDate.get(date) ?? 0
      if (need > available) shortDays.push({ date, required: need, available })
    }
    shortDays.sort((a, b) => a.date.localeCompare(b.date))
    if (availableDays < required) {
      warnings.push(`Only ${availableDays} available person-days for ${required} required shift-slots — full coverage is impossible with current staff.`)
    }
    if (shortDays.length) {
      const worst = shortDays.reduce((w, d) => (d.required - d.available > w.required - w.available ? d : w))
      warnings.push(
        `On ${shortDays.length} day${shortDays.length === 1 ? '' : 's'} the minimum headcount is higher than the eligible people available (worst: ${worst.date}, ${worst.required} needed, ${worst.available} available).`,
      )
    }
  }
  const operatingDays = new Set(demand.map((d) => d.date)).size
  return { demand, required, brandProcesses, operatingDays, candidates, availableDays, unstaffable, shortDays, errors, warnings }
}

/* --------------------------------- Result --------------------------------- */

export type OptimizationStatus = 'optimal' | 'best_feasible'

export interface RemovedEntry {
  employeeId: string
  date: string
  brandId?: string
  processId?: string
  /** Validation code of the broken rule (e.g. `leave`, `weekly_off`). */
  code: string
  reason: string
  /** True when the entry was outside the run's scope (its slot is not re-staffed by this run). */
  outOfScope?: boolean
}

export interface GenerationStats {
  /** Σ required over in-scope slots. */
  required: number
  /** Σ min(assigned, required), locked entries included. */
  filled: number
  shortfall: number
  /** Shifts created by the generator (all passes). */
  generated: number
  brandMinimumAssignments: number
  bufferAssignments: number
  /** Locked entries kept as they were (valid manual or out-of-scope shifts, marked offs). */
  lockedKept: number
  /** Existing entries dropped because they broke a hard rule (in or out of scope), with reasons. */
  removed: RemovedEntry[]
  /** Successful augmenting-path reassignments. */
  augmentations: number
  /** Generated shifts identical to the assignment they replaced. */
  keptFromPublished: number
  status: OptimizationStatus
  durationMs: number
}

export interface GenerationResult {
  entries: RosterEntry[]
  stats: GenerationStats
  unfilled: Array<DemandSlot & { shortfall: number }>
}

/* ---------------------------------- Engine --------------------------------- */

/** Soft-preference weights (higher = preferred). */
const WEIGHT = {
  sameAssignmentAsYesterday: 12,
  sameBrandAsYesterday: 7,
  brandSwitch: -4,
  samePublishedAssignment: 8,
  samePublishedBrand: 4,
  primaryBrand: 4,
  primarySkill: 6,
  trainedSkill: 3,
  untrainedSkill: -6,
  crossPod: -10,
  /** × utilisation so far (shifts ÷ schedulable days) — the fairness term. */
  workload: -40,
  /** × other open slots the person could fill today. */
  flexibility: -2,
}

interface DaySlot {
  slot: DemandSlot
  brand: Brand
  rank: number
  /** Positions left after locked entries. */
  need: number
  locked: number
  members: string[]
  eligible: Employee[]
}

const slotKey = (brandId: string, processId: string, date: string) => `${brandId}|${processId}|${date}`

export function generateRoster(config: GeneratorConfig, data: GeneratorData): GenerationResult {
  const started = performance.now()
  const pre = preflight(config, data)
  if (pre.errors.length) throw new GeneratorError(pre.errors[0])

  const { month } = config
  const dates = monthDates(month)
  const now = new Date().toISOString()
  const brandById = new Map(data.brands.map((b) => [b.id, b]))
  const people = new Map(data.employees.map((e) => [e.id, e]))
  const ctx = { brands: brandById }
  const priority = new Map(data.processes.map((p) => [p.id, PROCESS_PRIORITY[p.priority]?.rank ?? 2]))

  const availabilityCache = new Map<string, Availability>()
  const availability = (e: Employee, iso: string) => {
    const k = entryKey(e.id, iso)
    let a = availabilityCache.get(k)
    if (!a) {
      a = getAvailability(e, iso)
      availabilityCache.set(k, a)
    }
    return a
  }

  /* 1. Base roster → locked entries + baseline (assignments being replaced). */
  const base = new Map<string, RosterEntry>()
  for (const e of data.published) if (e.date.startsWith(`${month}-`)) base.set(entryKey(e.employeeId, e.date), e)
  if (config.keepManual) {
    for (const e of data.previousDraft ?? []) if (e.source === 'manual' && e.date.startsWith(`${month}-`)) base.set(entryKey(e.employeeId, e.date), e)
  }

  const out = new Map<string, RosterEntry>()
  const baseline = new Map<string, RosterEntry>()
  const removed: RemovedEntry[] = []
  // Neighbouring-month shifts, consulted only for dates outside this month.
  const adjacent = new Map((data.adjacent ?? []).filter((e) => !e.date.startsWith(`${month}-`)).map((e) => [entryKey(e.employeeId, e.date), e]))
  const owns = (e: RosterEntry) => ownsShift(config, brandById.get(e.brandId ?? ''), e.processId)
  const drop = (e: RosterEntry, code: string, reason: string) =>
    removed.push({ employeeId: e.employeeId, date: e.date, brandId: e.brandId, processId: e.processId, code, reason, outOfScope: e.kind === 'shift' && !owns(e) })

  // Every existing entry is checked against the global rules — in or out of scope.
  // Valid entries outside the scope are kept untouched; invalid ones are removed
  // with a reason (never silently), so the draft holds no unresolved errors.
  for (const [k, e] of base) {
    const employee = people.get(e.employeeId)
    if (!employee) {
      drop(e, 'employee_missing', 'Employee no longer exists.')
      continue
    }
    if (e.kind !== 'shift') {
      out.set(k, e) // manager-marked offs / holidays are always kept
      continue
    }
    const error = validateEntry(e, employee, availability(employee, e.date), ctx).find((i) => i.level === 'error')
    if (error) {
      drop(e, error.code, error.message)
      continue
    }
    if (!owns(e) || (config.keepManual && e.source === 'manual')) out.set(k, e)
    else baseline.set(k, e)
  }

  // Kept shifts must not overlap each other or the adjacent months' shifts
  // (e.g. a night shift followed by a morning shift). Manual entries win over
  // seeded/generated ones; otherwise the earlier day is kept.
  const lockedShifts = new Map<string, RosterEntry[]>()
  for (const e of out.values()) {
    if (e.kind !== 'shift') continue
    const list = lockedShifts.get(e.employeeId)
    if (list) list.push(e)
    else lockedShifts.set(e.employeeId, [e])
  }
  for (const [id, list] of lockedShifts) {
    const employee = people.get(id)!
    const shiftName = (e: RosterEntry) => e.shift ?? employee.shift
    const clash = (first: RosterEntry, second: RosterEntry) => shiftsOverlapAcrossDays(shiftName(first), shiftName(second))
    const overlapReason = (first: RosterEntry, second: RosterEntry) =>
      `${employee.name}'s ${shiftName(first)} shift on ${formatShortDate(first.date)} overlaps the ${shiftName(second)} shift on ${formatShortDate(second.date)}.`
    list.sort((a, b) => a.date.localeCompare(b.date))
    const dayBefore = (iso: string) => toIsoDate(addDays(parseIsoDate(iso), -1))
    let prev: RosterEntry | undefined = adjacent.get(entryKey(id, dayBefore(list[0].date)))
    if (prev?.kind !== 'shift') prev = undefined
    for (const e of list) {
      if (prev && prev.date === dayBefore(e.date) && clash(prev, e)) {
        const prevInMonth = prev.date.startsWith(`${month}-`)
        if (prevInMonth && e.source === 'manual' && prev.source !== 'manual') {
          out.delete(entryKey(id, prev.date))
          drop(prev, 'overlap', overlapReason(prev, e))
          prev = e
        } else {
          out.delete(entryKey(id, e.date))
          drop(e, 'overlap', overlapReason(prev, e))
        }
        continue
      }
      prev = e
    }
    const last = prev?.date.startsWith(`${month}-`) ? prev : undefined
    const after = last && adjacent.get(entryKey(id, toIsoDate(addDays(parseIsoDate(last.date), 1))))
    if (last && after?.kind === 'shift' && clash(last, after)) {
      out.delete(entryKey(id, last.date))
      drop(last, 'overlap', overlapReason(last, after))
    }
  }
  const lockedKept = out.size
  const lockedByDate = new Map<string, RosterEntry[]>()
  for (const e of out.values()) {
    if (e.kind !== 'shift' || !e.brandId || !e.processId) continue
    const list = lockedByDate.get(e.date)
    if (list) list.push(e)
    else lockedByDate.set(e.date, [e])
  }

  /* 2. Per-employee running state for the soft preferences. */
  const candidates = [...pre.candidates].sort((a, b) => a.id.localeCompare(b.id))
  // brand|process keys each candidate may staff (mapping + cross-pod rule), so slot eligibility is a set lookup.
  const staffable = new Map(
    candidates.map((e) => [
      e.id,
      new Set(
        e.assignments.flatMap((a) => {
          const brand = brandById.get(a.brandId)
          return brand ? a.processIds.filter((pid) => canStaff(e, brand, pid, config.allowCrossPod)).map((pid) => `${a.brandId}|${pid}`) : []
        }),
      ),
    ]),
  )
  const load = new Map<string, number>()
  const seen = new Map<string, number>()
  const lastWorked = new Map<string, { brandId?: string; processId?: string }>()
  const shiftOf = (entry: RosterEntry | undefined, e: Employee): ShiftId | undefined => (entry?.kind === 'shift' ? (entry.shift ?? e.shift) : undefined)
  const dayEntry = (employeeId: string, iso: string) => out.get(entryKey(employeeId, iso)) ?? adjacent.get(entryKey(employeeId, iso))

  const slotsByDate = new Map<string, DemandSlot[]>()
  for (const s of pre.demand) {
    const list = slotsByDate.get(s.date)
    if (list) list.push(s)
    else slotsByDate.set(s.date, [s])
  }

  const unfilled: GenerationResult['unfilled'] = []
  let required = 0
  let filled = 0
  let generated = 0
  let augmentations = 0
  let brandMinimumAssignments = 0
  let bufferAssignments = 0
  let keptFromPublished = 0

  for (const iso of dates) {
    const prevIso = toIsoDate(addDays(parseIsoDate(iso), -1))
    const nextIso = toIsoDate(addDays(parseIsoDate(iso), 1))

    // Locked shifts already on duty today, per slot.
    const lockedToday = lockedByDate.get(iso) ?? []
    const lockedCount = new Map<string, number>()
    for (const entry of lockedToday) {
      const k = slotKey(entry.brandId!, entry.processId!, iso)
      lockedCount.set(k, (lockedCount.get(k) ?? 0) + 1)
    }

    // Free people today: schedulable, nothing locked, no overlap with neighbouring shifts.
    const free = candidates.filter((e) => {
      if (out.has(entryKey(e.id, iso)) || !isSchedulable(availability(e, iso))) return false
      const prev = shiftOf(dayEntry(e.id, prevIso), e)
      const next = shiftOf(dayEntry(e.id, nextIso), e)
      return !(prev && shiftsOverlapAcrossDays(prev, e.shift)) && !(next && shiftsOverlapAcrossDays(e.shift, next))
    })
    for (const e of free) seen.set(e.id, (seen.get(e.id) ?? 0) + 1)

    const daySlots: DaySlot[] = (slotsByDate.get(iso) ?? [])
      .map((slot) => {
        const brand = brandById.get(slot.brandId)!
        const locked = lockedCount.get(slotKey(slot.brandId, slot.processId, iso)) ?? 0
        return {
          slot,
          brand,
          rank: priority.get(slot.processId) ?? 2,
          need: Math.max(0, slot.required - locked),
          locked,
          members: [],
          eligible: free.filter((e) => staffable.get(e.id)!.has(`${slot.brandId}|${slot.processId}`)),
        }
      })
      .sort((a, b) => a.rank - b.rank || a.slot.brandId.localeCompare(b.slot.brandId) || a.slot.processId.localeCompare(b.slot.processId))

    const assignedTo = new Map<string, number>()
    const options = new Map<string, number>()
    for (const s of daySlots) for (const e of s.eligible) options.set(e.id, (options.get(e.id) ?? 0) + 1)

    const score = (e: Employee, s: DaySlot) => {
      const { brandId, processId } = s.slot
      let v = 0
      const last = lastWorked.get(e.id)
      if (last) {
        if (last.brandId === brandId && last.processId === processId) v += WEIGHT.sameAssignmentAsYesterday
        else if (last.brandId === brandId) v += WEIGHT.sameBrandAsYesterday
        else v += WEIGHT.brandSwitch
      }
      const old = baseline.get(entryKey(e.id, iso))
      if (old?.brandId === brandId) v += old.processId === processId ? WEIGHT.samePublishedAssignment : WEIGHT.samePublishedBrand
      if (e.assignments[0]?.brandId === brandId) v += WEIGHT.primaryBrand
      v += e.processIds[0] === processId ? WEIGHT.primarySkill : e.processIds.includes(processId) ? WEIGHT.trainedSkill : WEIGHT.untrainedSkill
      if (s.brand.podId !== e.podId) v += WEIGHT.crossPod
      v += WEIGHT.workload * ((load.get(e.id) ?? 0) / Math.max(1, seen.get(e.id) ?? 1))
      v += WEIGHT.flexibility * ((options.get(e.id) ?? 1) - 1)
      return v
    }
    // Scores only depend on state that is fixed for the day, so each slot's ranking is computed once.
    const rankedBySlot = daySlots.map((s) => {
      const scored = s.eligible.map((e) => ({ e, v: score(e, s) }))
      scored.sort((a, b) => b.v - a.v || a.e.id.localeCompare(b.e.id))
      return scored.map((x) => x.e)
    })

    // 2. Greedy rounds, scarcest slot first.
    const openOf = (s: DaySlot) => s.need - s.members.length
    for (let progress = true; progress; ) {
      progress = false
      const spare = new Map<number, number>()
      daySlots.forEach((s, i) => {
        if (openOf(s) > 0) spare.set(i, s.eligible.reduce((n, e) => n + (assignedTo.has(e.id) ? 0 : 1), 0) - openOf(s))
      })
      const order = [...spare.keys()].sort((a, b) => spare.get(a)! - spare.get(b)! || daySlots[a].rank - daySlots[b].rank || a - b)
      for (const i of order) {
        const s = daySlots[i]
        if (openOf(s) <= 0) continue
        const pick = rankedBySlot[i].find((e) => !assignedTo.has(e.id))
        if (!pick) continue
        s.members.push(pick.id)
        assignedTo.set(pick.id, i)
        progress = true
      }
    }

    // 3. Augmenting-path repair: proves the day's coverage is maximal.
    // A slot reached by a failed search can never be augmented later today (Berge), so it is marked dead and skipped.
    const dead = new Set<number>()
    const augment = (start: number): boolean => {
      const parent = new Map<number, { employeeId: string; to: number }>()
      const visited = new Set([start])
      const queue = [start]
      for (let head = 0; head < queue.length; head++) {
        const x = queue[head]
        for (const e of rankedBySlot[x]) {
          const current = assignedTo.get(e.id)
          if (current === x) continue
          if (current === undefined) {
            daySlots[x].members.push(e.id)
            assignedTo.set(e.id, x)
            for (let target = x; target !== start;) {
              const step = parent.get(target)!
              const from = daySlots[target]
              from.members.splice(from.members.indexOf(step.employeeId), 1)
              daySlots[step.to].members.push(step.employeeId)
              assignedTo.set(step.employeeId, step.to)
              target = step.to
            }
            return true
          }
          if (!visited.has(current) && !dead.has(current)) {
            visited.add(current)
            parent.set(current, { employeeId: e.id, to: x })
            queue.push(current)
          }
        }
      }
      for (const v of visited) dead.add(v)
      return false
    }
    daySlots.forEach((s, i) => {
      while (openOf(s) > 0 && !dead.has(i) && augment(i)) augmentations++
    })

    // Coverage bookkeeping for minimums (before extra passes).
    for (const s of daySlots) {
      required += s.slot.required
      filled += Math.min(s.slot.required, s.locked + s.members.length)
      const short = s.slot.required - s.locked - s.members.length
      if (short > 0) unfilled.push({ ...s.slot, shortfall: short })
    }

    // 4. Brand minimum daily coverage (distinct people on duty).
    const brandsToday = [...new Set(daySlots.map((s) => s.brand))]
    for (const brand of brandsToday) {
      const slots = daySlots.filter((s) => s.brand === brand)
      const onDuty = () => {
        const ids = new Set(slots.flatMap((s) => s.members))
        for (const e of lockedToday) if (e.brandId === brand.id) ids.add(e.employeeId)
        return ids.size
      }
      while (onDuty() < brand.minDailyCoverage) {
        const best = slots
          .flatMap((s) =>
            s.eligible.filter((e) => !assignedTo.has(e.id)).map((e) => ({ e, s, v: score(e, s) - 10 * ((s.locked + s.members.length) / s.slot.required) })),
          )
          .sort((a, b) => b.v - a.v || a.e.id.localeCompare(b.e.id))[0]
        if (!best) break
        best.s.members.push(best.e.id)
        assignedTo.set(best.e.id, daySlots.indexOf(best.s))
        brandMinimumAssignments++
      }
    }

    // 5. Optional buffer staff: least-loaded free people to the least-covered slots.
    if (config.useSpareCapacity) {
      const spareFree = free
        .filter((e) => !assignedTo.has(e.id) && options.has(e.id))
        .sort(
          (a, b) =>
            (load.get(a.id) ?? 0) / Math.max(1, seen.get(a.id) ?? 1) - (load.get(b.id) ?? 0) / Math.max(1, seen.get(b.id) ?? 1) || a.id.localeCompare(b.id),
        )
      const eligibleSets = daySlots.map((s) => new Set(s.eligible))
      for (const e of spareFree) {
        const target = daySlots
          .filter((_, i) => eligibleSets[i].has(e))
          .sort((a, b) => (a.locked + a.members.length) / a.slot.required - (b.locked + b.members.length) / b.slot.required || score(e, b) - score(e, a))[0]
        if (!target) continue
        target.members.push(e.id)
        assignedTo.set(e.id, daySlots.indexOf(target))
        bufferAssignments++
      }
    }

    // Materialise the day.
    for (const s of daySlots) {
      for (const id of s.members) {
        const employee = people.get(id)!
        const k = entryKey(id, iso)
        const old = baseline.get(k)
        if (old && old.brandId === s.slot.brandId && old.processId === s.slot.processId) keptFromPublished++
        out.set(k, {
          employeeId: id,
          date: iso,
          kind: 'shift',
          brandId: s.slot.brandId,
          processId: s.slot.processId,
          shift: employee.shift,
          source: 'generated',
          updatedAt: now,
        })
        generated++
      }
    }
    for (const e of candidates) {
      const entry = out.get(entryKey(e.id, iso))
      if (entry?.kind === 'shift') {
        load.set(e.id, (load.get(e.id) ?? 0) + 1)
        lastWorked.set(e.id, { brandId: entry.brandId, processId: entry.processId })
      }
    }
  }

  const entries = [...out.values()].sort((a, b) => a.employeeId.localeCompare(b.employeeId) || a.date.localeCompare(b.date))
  return {
    entries,
    unfilled,
    stats: {
      required,
      filled,
      shortfall: required - filled,
      generated,
      brandMinimumAssignments,
      bufferAssignments,
      lockedKept,
      removed,
      augmentations,
      keptFromPublished,
      status: required - filled === 0 ? 'optimal' : 'best_feasible',
      durationMs: Math.round(performance.now() - started),
    },
  }
}
