/**
 * Roster draft analysis — summary metrics plus actionable issues with causes
 * and recommendations. Recomputed from the draft's current entries, so it
 * stays correct after manual edits and after leave or mapping changes.
 */
import { entryKey, monthDates } from '@/lib/roster'
import { WEEKDAYS, WEEKDAY_BY_JS_DAY } from '@/lib/workforce'
import type { Brand, Employee, LeaveRequest, Process, RosterEntry } from '@/types/domain'
import { formatShortDate, parseIsoDate } from '@/utils/date'
import { getAvailability, isSchedulable, type Availability } from './rosterAvailability'
import { getRosterCoverage, type RosterCoverage } from './rosterCoverage'
import {
  canStaff,
  isSlotInScope,
  monthHolidays,
  scopeCandidates,
  scopedBrandRules,
  scopedDemand,
  scopeEmployees,
  type GenerationStats,
  type GeneratorConfig,
} from './rosterGenerator'
import { validateRoster, type RosterViolation } from './rosterValidation'

export type InsightSeverity = 'critical' | 'high' | 'medium' | 'low'
export type InsightCategory = 'understaffed' | 'uncovered' | 'availability' | 'leave' | 'conflict' | 'unassigned' | 'brand_minimum'

export interface InsightItem {
  label: string
  detail?: string
  employeeId?: string
  date?: string
}

export interface RosterInsight {
  id: string
  category: InsightCategory
  severity: InsightSeverity
  title: string
  /** Why it happens. */
  detail: string
  recommendation: string
  items: InsightItem[]
  /** Day to open for review. */
  date?: string
}

export interface WorkloadStats {
  employees: number
  min: number
  max: number
  average: number
  stdDev: number
}

export interface DraftMetrics {
  scopeEmployees: number
  candidates: number
  employeesScheduled: number
  assignments: number
  required: number
  filled: number
  coverage: number | null
  shortage: number
  /** Coverage of the whole month roster (all active brands), independent of the generation scope. */
  overall: { required: number; filled: number; coverage: number | null; shortage: number }
  understaffedProcesses: number
  uncoveredDays: number
  unassignableEmployees: number
  idleEmployees: number
  idleDays: number
  conflicts: number
  workload: WorkloadStats
  brandSwitches: number
  changes: { kept: number; changed: number; added: number; removed: number }
}

export interface DraftAnalysis {
  metrics: DraftMetrics
  insights: RosterInsight[]
  coverage: RosterCoverage
  /** Genuine validation errors (they block publishing), with reasons. */
  violations: RosterViolation[]
}

export interface AnalysisData {
  employees: Employee[]
  brands: Brand[]
  processes: Process[]
  leaves: LeaveRequest[]
  published: RosterEntry[]
  stats?: GenerationStats
  /** Published shifts of the neighbouring months, for overlap checks across the month boundary. */
  adjacent?: RosterEntry[]
}

export const SEVERITY_ORDER: Record<InsightSeverity, number> = { critical: 0, high: 1, medium: 2, low: 3 }

const plural = (n: number, word: string, many = `${word}s`) => `${n} ${n === 1 ? word : many}`
const weekdayLabel = (iso: string) => WEEKDAYS.find((w) => w.id === WEEKDAY_BY_JS_DAY[parseIsoDate(iso).getDay()])?.label ?? ''

export function analyseRosterDraft(config: GeneratorConfig, entries: RosterEntry[], data: AnalysisData): DraftAnalysis {
  const { month } = config
  const dates = monthDates(month)
  const brandById = new Map(data.brands.map((b) => [b.id, b]))
  const processById = new Map(data.processes.map((p) => [p.id, p]))
  const people = new Map(data.employees.map((e) => [e.id, e]))
  const ctx = { brands: brandById }
  const slotName = (brandId: string, processId: string) => `${brandById.get(brandId)?.name ?? brandId} · ${processById.get(processId)?.name ?? processId}`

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

  /* ----------------------------- Validation ----------------------------- */
  const monthEntries = entries.filter((e) => e.date.startsWith(`${month}-`))
  const entryMap = new Map(monthEntries.map((e) => [entryKey(e.employeeId, e.date), e]))
  // Whole-roster validation (per-entry rules, duplicates, overlaps incl. the adjacent months).
  const broken = validateRoster(month, monthEntries, data.employees, ctx, { adjacent: data.adjacent, availability })
  // Shifts that break no per-entry rule are worked and count towards coverage (overlapping ones are flagged, not discounted).
  const ruleBroken = new Set(broken.filter((b) => b.code !== 'overlap').map((b) => b.entry))
  const validShifts = monthEntries.filter((e) => e.kind === 'shift' && !ruleBroken.has(e))

  // Indexes used by the checks below (avoid rescanning every shift per employee / brand / day).
  const shiftsByEmployee = new Map<string, RosterEntry[]>()
  const onDutyByBrandDate = new Map<string, Set<string>>()
  for (const e of validShifts) {
    const list = shiftsByEmployee.get(e.employeeId)
    if (list) list.push(e)
    else shiftsByEmployee.set(e.employeeId, [e])
    const k = `${e.brandId}|${e.date}`
    const set = onDutyByBrandDate.get(k)
    if (set) set.add(e.employeeId)
    else onDutyByBrandDate.set(k, new Set([e.employeeId]))
  }

  /* ------------------------------ Coverage ------------------------------ */
  const scopeRules = scopedBrandRules(data.brands, config)
  const coverage = getRosterCoverage(dates, scopeRules, validShifts, monthHolidays(dates))
  // Whole roster (every active brand), so a scoped run still reports the month's real staffing.
  const isScoped = config.podIds.length > 0 || config.brandIds.length > 0 || config.processIds.length > 0
  const overall = isScoped ? getRosterCoverage(dates, scopedBrandRules(data.brands, { podIds: [], brandIds: [], processIds: [] }), validShifts, monthHolidays(dates)) : coverage
  const demand = scopedDemand(month, data.brands, config)
  const scoped = validShifts.filter((e) => isSlotInScope(config, brandById.get(e.brandId ?? ''), e.processId))
  const candidates = scopeCandidates(data.employees, data.brands, config)
  const scopeStaff = scopeEmployees(data.employees, data.brands, config)

  const demandByDate = new Map<string, typeof demand>()
  for (const s of demand) {
    const list = demandByDate.get(s.date)
    if (list) list.push(s)
    else demandByDate.set(s.date, [s])
  }
  // brand|process keys each employee may staff under the draft's cross-pod rule.
  const staffableCache = new Map<string, Set<string>>()
  const staffable = (e: Employee) => {
    let set = staffableCache.get(e.id)
    if (!set) {
      set = new Set(
        e.assignments.flatMap((a) => {
          const brand = brandById.get(a.brandId)
          return brand ? a.processIds.filter((pid) => canStaff(e, brand, pid, config.allowCrossPod)).map((pid) => `${a.brandId}|${pid}`) : []
        }),
      )
      staffableCache.set(e.id, set)
    }
    return set
  }

  /** Employee is free (schedulable, nothing rostered) and could staff an in-scope slot on `iso`. */
  const isIdle = (e: Employee, iso: string) =>
    !entryMap.has(entryKey(e.id, iso)) &&
    isSchedulable(availability(e, iso)) &&
    (demandByDate.get(iso) ?? []).some((s) => staffable(e).has(`${s.brandId}|${s.processId}`))

  const idleByEmployee = new Map<string, string[]>()
  for (const e of candidates) {
    const days = dates.filter((d) => isIdle(e, d))
    if (days.length) idleByEmployee.set(e.id, days)
  }

  const insights: RosterInsight[] = []

  /* --------------------------- Understaffing ---------------------------- */
  const understaffed = coverage.processes.filter((p) => p.shortage > 0)
  for (const row of understaffed) {
    const process = processById.get(row.processId)
    const name = slotName(row.brand.id, row.processId)
    const shortDays = [...row.days.values()].filter((d) => d.shortage > 0)
    const mapped = data.employees.filter((e) => canStaff(e, row.brand, row.processId, config.allowCrossPod))
    const crossPodOnly = !config.allowCrossPod ? data.employees.filter((e) => canStaff(e, row.brand, row.processId, true) && e.podId !== row.brand.podId) : []

    let leave = 0
    let off = 0
    let busy = 0
    for (const d of shortDays) {
      for (const e of mapped) {
        const a = availability(e, d.date)
        if (a.status === 'leave') leave++
        else if (a.status === 'weekly_off') off++
        else if (entryMap.has(entryKey(e.id, d.date)) && !d.employeeIds.includes(e.id)) busy++
      }
    }
    const detail =
      mapped.length === 0
        ? `No active employee is mapped to ${name}${crossPodOnly.length ? ' in the owning pod (cross-pod support is off)' : ''}.`
        : `${plural(mapped.length, 'employee')} mapped. Across the ${plural(shortDays.length, 'short day')}: ${leave} person-days on approved leave, ${off} on weekly off and ${busy} needed on other processes.`

    // People trained on the process (or on the brand) who are idle on the short days but not mapped to it.
    const suggestions = data.employees
      .filter((e) => e.status !== 'inactive' && !canStaff(e, row.brand, row.processId, true))
      .filter((e) => e.processIds.includes(row.processId) || e.assignments.some((a) => a.brandId === row.brand.id))
      .filter((e) => config.allowCrossPod || e.podId === row.brand.podId)
      .map((e) => ({
        e,
        free: shortDays.filter((d) => !entryMap.has(entryKey(e.id, d.date)) && isSchedulable(availability(e, d.date))).length,
        trained: e.processIds.includes(row.processId),
      }))
      .filter((s) => s.free > 0)
      .sort((a, b) => Number(b.trained) - Number(a.trained) || b.free - a.free || a.e.name.localeCompare(b.e.name))
      .slice(0, 3)

    const weekdayCounts = new Map<string, number>()
    for (const d of shortDays) weekdayCounts.set(weekdayLabel(d.date), (weekdayCounts.get(weekdayLabel(d.date)) ?? 0) + d.shortage)
    const worstWeekday = [...weekdayCounts].sort((a, b) => b[1] - a[1])[0]

    const recommendation = suggestions.length
      ? `Map ${suggestions.map((s) => `${s.e.name} (${s.trained ? `trained on ${process?.shortName ?? 'this process'}` : 'already on this brand'}, free ${plural(s.free, 'short day')})`).join(', ')} to ${name} in their employee profile, then regenerate.`
      : crossPodOnly.length
        ? `Enable cross-pod support — ${plural(crossPodOnly.length, 'employee')} from other pods ${crossPodOnly.length === 1 ? 'is' : 'are'} mapped to ${name}.`
        : `No trained employee is free on these days. Cross-train staff on ${process?.name ?? 'this process'}, move weekly offs away from ${worstWeekday?.[0] ?? 'the busiest day'}s, or lower the minimum staffing of ${row.minStaff}/day.`

    const severity: InsightSeverity =
      process?.priority === 'critical' || (row.percent ?? 0) < 50 ? 'critical' : row.understaffedDays >= 5 || process?.priority === 'high' ? 'high' : 'medium'
    insights.push({
      id: `understaffed:${row.key}`,
      category: 'understaffed',
      severity,
      title: `${name} short ${plural(row.shortage, 'shift')} on ${plural(row.understaffedDays, 'day')}`,
      detail: `${row.percent ?? 0}% covered (${row.filled}/${row.required}). ${detail}`,
      recommendation,
      items: shortDays.map((d) => ({ label: formatShortDate(d.date), detail: `${d.assigned}/${d.required} assigned`, date: d.date })),
      date: shortDays[0]?.date,
    })
  }

  /* --------------------------- Uncovered days --------------------------- */
  const uncovered = new Map<string, string[]>()
  for (const row of coverage.processes) {
    for (const d of row.days.values()) {
      if (d.assigned === 0 && d.required > 0) uncovered.set(d.date, [...(uncovered.get(d.date) ?? []), slotName(row.brand.id, row.processId)])
    }
  }
  if (uncovered.size) {
    const days = [...uncovered].sort((a, b) => a[0].localeCompare(b[0]))
    insights.push({
      id: 'uncovered',
      category: 'uncovered',
      severity: 'critical',
      title: `${plural(days.length, 'working day')} with processes nobody is covering`,
      detail: 'These brand processes operate on these days but have no one assigned at all — customers would go unanswered.',
      recommendation: 'Open each day and assign anyone mapped to the process, or map more employees to these brand processes and regenerate.',
      items: days.map(([date, names]) => ({ label: formatShortDate(date), detail: names.join(', '), date })),
      date: days[0][0],
    })
  }

  /* ------------------------ Insufficient availability ------------------------ */
  const scarce: InsightItem[] = []
  for (const [iso, slots] of [...demandByDate].sort((a, b) => a[0].localeCompare(b[0]))) {
    const required = slots.reduce((s, x) => s + x.required, 0)
    let available = 0
    let onLeave = 0
    let weeklyOff = 0
    for (const e of candidates) {
      const a = availability(e, iso)
      const entry = entryMap.get(entryKey(e.id, iso))
      if (a.status === 'leave') onLeave++
      else if (a.status === 'weekly_off') weeklyOff++
      if (isSchedulable(a) && (!entry || (entry.kind === 'shift' && isSlotInScope(config, brandById.get(entry.brandId ?? ''), entry.processId)))) available++
    }
    if (available < required)
      scarce.push({
        label: formatShortDate(iso),
        detail: `${required} needed · ${available} available (${onLeave} on leave, ${weeklyOff} weekly off)`,
        date: iso,
      })
  }
  if (scarce.length) {
    insights.push({
      id: 'availability',
      category: 'availability',
      severity: 'high',
      title: `Not enough available staff on ${plural(scarce.length, 'day')}`,
      detail: 'Required positions exceed the number of mapped employees who are available — no roster can fully cover these days.',
      recommendation:
        'Reschedule non-urgent leave, stagger weekly offs onto quieter days, add staff to these brands, or reduce minimum staffing for these days.',
      items: scarce,
      date: scarce[0].date,
    })
  }

  /* -------------------------------- Leave -------------------------------- */
  const leaveBroken = broken.filter((b) => b.code === 'leave')
  if (leaveBroken.length) {
    insights.push({
      id: 'leave-conflicts',
      category: 'leave',
      severity: 'high',
      title: `${plural(leaveBroken.length, 'shift')} scheduled during approved leave`,
      detail: 'Leave was approved after these shifts were planned, or they were kept as manual assignments.',
      recommendation: 'Remove or reassign these shifts. Regenerating with these employees in scope fixes them automatically.',
      items: leaveBroken.map((b) => ({
        label: `${b.employee?.name ?? b.entry.employeeId} · ${formatShortDate(b.entry.date)}`,
        detail: b.message,
        employeeId: b.entry.employeeId,
        date: b.entry.date,
      })),
      date: leaveBroken[0].entry.date,
    })
  }
  const removedLeave = data.stats?.removed.filter((r) => r.code === 'leave') ?? []
  if (removedLeave.length) {
    insights.push({
      id: 'leave-removed',
      category: 'leave',
      severity: 'low',
      title: `${plural(removedLeave.length, 'published shift')} dropped for approved leave`,
      detail: 'The published roster had shifts on days these employees are now on approved leave; the generator did not carry them over.',
      recommendation: 'No action needed — the positions were re-staffed where possible. Publish to replace the outdated roster.',
      items: removedLeave.map((r) => ({
        label: `${people.get(r.employeeId)?.name ?? r.employeeId} · ${formatShortDate(r.date)}`,
        detail: r.reason,
        employeeId: r.employeeId,
        date: r.date,
      })),
    })
  }
  const removedOther = data.stats?.removed.filter((r) => r.code !== 'leave') ?? []
  if (removedOther.length) {
    insights.push({
      id: 'removed',
      category: 'conflict',
      severity: 'low',
      title: `${plural(removedOther.length, 'invalid entry', 'invalid entries')} removed during generation`,
      detail:
        'These entries broke a hard rule (paused or deleted brand, unmapped process, weekly off, overlapping shift, …) and were not carried into the draft. Valid entries — inside or outside the scope — are always kept.',
      recommendation: removedOther.some((r) => r.outOfScope)
        ? 'Entries marked “outside scope” were removed but their slots were not re-staffed by this run — include those brands in the scope and regenerate to fill them.'
        : 'No action needed — the affected positions were re-staffed where possible.',
      items: removedOther.map((r) => ({
        label: `${people.get(r.employeeId)?.name ?? r.employeeId} · ${formatShortDate(r.date)}`,
        detail: `${r.outOfScope ? 'Outside scope · ' : ''}${r.reason}`,
        employeeId: people.has(r.employeeId) ? r.employeeId : undefined,
        date: r.date,
      })),
      date: removedOther[0].date,
    })
  }
  const pending = data.leaves.filter((l) => l.status === 'pending' && l.endDate >= dates[0] && l.startDate <= dates[dates.length - 1])
  const pendingItems = pending.flatMap((l) => {
    const shifts = (shiftsByEmployee.get(l.employeeId) ?? []).filter((e) => e.date >= l.startDate && e.date <= l.endDate)
    return shifts.length
      ? [
          {
            label: people.get(l.employeeId)?.name ?? l.employeeId,
            detail: `Pending leave ${formatShortDate(l.startDate)}–${formatShortDate(l.endDate)} · ${plural(shifts.length, 'scheduled shift')}`,
            employeeId: l.employeeId,
            date: shifts[0].date,
          },
        ]
      : []
  })
  if (pendingItems.length) {
    insights.push({
      id: 'leave-pending',
      category: 'leave',
      severity: 'medium',
      title: `${plural(pendingItems.length, 'pending leave request')} overlap scheduled shifts`,
      detail: 'Pending leave never blocks scheduling, but approving these requests will turn the overlapping shifts into conflicts.',
      recommendation: 'Decide these requests in Leave Management before publishing, then regenerate so approved leave is respected.',
      items: pendingItems,
      date: pendingItems[0].date,
    })
  }

  /* ------------------------- Scheduling conflicts ------------------------- */
  const otherBroken = broken.filter((b) => b.code !== 'leave')
  if (otherBroken.length) {
    insights.push({
      id: 'conflicts',
      category: 'conflict',
      severity: 'high',
      title: `${plural(otherBroken.length, 'scheduling conflict')}`,
      detail: 'These entries break a roster rule: weekly off, overlapping shifts, unmapped brand process, closed calendar or a removed brand/process.',
      recommendation:
        'Open each entry to reassign or remove it. Conflicts outside the generation scope are kept as they are — include them in the scope and regenerate to resolve them automatically.',
      items: otherBroken.map((b) => ({
        label: `${b.employee?.name ?? b.entry.employeeId} · ${formatShortDate(b.entry.date)}`,
        detail: b.message,
        employeeId: b.employee ? b.entry.employeeId : undefined,
        date: b.entry.date,
      })),
      date: otherBroken[0].entry.date,
    })
  }

  /* -------------------------- Unassigned employees -------------------------- */
  const scheduledIds = new Set(scoped.map((e) => e.employeeId))
  const candidateIds = new Set(candidates.map((e) => e.id))
  const unassignable = scopeStaff
    .filter((e) => !scheduledIds.has(e.id) && !idleByEmployee.has(e.id))
    .map((e) => {
      let reason: string
      if (e.assignments.length === 0) reason = 'No brand or process mapping in their profile.'
      else if (!candidateIds.has(e.id)) {
        const crossPod = scopeRules.some((b) => b.processes.some((r) => canStaff(e, b, r.processId, true)))
        reason = crossPod
          ? 'Only mapped to brands of another pod and cross-pod support is off.'
          : 'Mapped only to brands or processes outside this selection, paused brands or inactive processes.'
      } else if (dates.every((d) => !isSchedulable(availability(e, d)))) reason = 'Unavailable all month (approved leave, weekly offs or joining date).'
      else if (dates.some((d) => isSchedulable(availability(e, d)) && !entryMap.has(entryKey(e.id, d))) === false)
        reason = 'Already rostered outside this selection (or marked off) on every day they are available.'
      else reason = 'Their mapped processes never operate on the days they are available.'
      return { e, reason }
    })
  if (unassignable.length) {
    insights.push({
      id: 'unassignable',
      category: 'unassigned',
      severity: 'medium',
      title: `${plural(unassignable.length, 'employee')} can’t be assigned`,
      detail: 'These employees have no day on which they are both available and mapped to an operating in-scope brand process.',
      recommendation: 'Update their brand/process mapping in Employees (or widen the generation scope) so they can share the load.',
      items: unassignable.map(({ e, reason }) => ({ label: `${e.name} (${e.id})`, detail: reason, employeeId: e.id })),
    })
  }
  const idleDays = [...idleByEmployee.values()].reduce((s, d) => s + d.length, 0)
  if (idleByEmployee.size) {
    const items = [...idleByEmployee]
      .sort((a, b) => b[1].length - a[1].length)
      .map(([id, days]) => ({
        label: people.get(id)?.name ?? id,
        detail: `${plural(days.length, 'idle day')}: ${days.slice(0, 6).map(formatShortDate).join(', ')}${days.length > 6 ? '…' : ''}`,
        employeeId: id,
        date: days[0],
      }))
    insights.push({
      id: 'idle',
      category: 'unassigned',
      severity: 'low',
      title: `${plural(idleByEmployee.size, 'employee')} with idle working days (${idleDays} in total)`,
      detail: config.useSpareCapacity
        ? 'Available and mapped, but every slot they could work was already full.'
        : 'Available and mapped, but every slot they could work already has its minimum staffing — the generator never over-staffs unless buffer staffing is on.',
      recommendation: understaffed.length
        ? 'Map idle employees to the understaffed processes listed above, or turn on “Use spare capacity as buffer staff” and regenerate.'
        : 'Turn on “Use spare capacity as buffer staff” to roster them as backup, or keep them free for training and leave cover.',
      items,
      date: items[0]?.date,
    })
  }

  /* ---------------------------- Brand minimum ---------------------------- */
  const brandShort: InsightItem[] = []
  let brandsBelow = 0
  for (const brand of scopeRules) {
    const days: string[] = []
    let worst = brand.minDailyCoverage
    for (const iso of dates) {
      if (!(demandByDate.get(iso) ?? []).some((s) => s.brandId === brand.id)) continue
      const onDuty = onDutyByBrandDate.get(`${brand.id}|${iso}`)?.size ?? 0
      if (onDuty < brand.minDailyCoverage) {
        days.push(iso)
        worst = Math.min(worst, onDuty)
      }
    }
    if (days.length) {
      brandsBelow++
      brandShort.push({
        label: brand.name,
        detail: `${plural(days.length, 'day')} below ${plural(brand.minDailyCoverage, 'person', 'people')} (lowest ${worst}) · from ${formatShortDate(days[0])}`,
        date: days[0],
      })
    }
  }
  if (brandShort.length) {
    insights.push({
      id: 'brand-minimum',
      category: 'brand_minimum',
      severity: 'medium',
      title: `${plural(brandsBelow, 'brand')} below minimum daily coverage`,
      detail: 'Each brand requires a minimum number of distinct people on duty across all its processes on every operating day.',
      recommendation:
        'Map more employees to these brands (their understaffed processes are listed above), or lower the brand’s minimum daily coverage on its profile if it is set too high.',
      items: brandShort,
      date: brandShort[0].date,
    })
  }

  insights.sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity] || a.title.localeCompare(b.title))

  /* ------------------------------- Metrics ------------------------------- */
  const shiftCounts = candidates
    .filter((e) => dates.some((d) => isSchedulable(availability(e, d))))
    .map((e) => shiftsByEmployee.get(e.id)?.length ?? 0)
  const average = shiftCounts.length ? shiftCounts.reduce((s, n) => s + n, 0) / shiftCounts.length : 0
  const stdDev = shiftCounts.length ? Math.sqrt(shiftCounts.reduce((s, n) => s + (n - average) ** 2, 0) / shiftCounts.length) : 0

  let brandSwitches = 0
  for (const original of shiftsByEmployee.values()) {
    const list = [...original].sort((a, b) => a.date.localeCompare(b.date))
    for (let i = 1; i < list.length; i++) if (list[i].brandId !== list[i - 1].brandId) brandSwitches++
  }

  const published = new Map(data.published.filter((e) => e.kind === 'shift' && e.date.startsWith(`${month}-`)).map((e) => [entryKey(e.employeeId, e.date), e]))
  const changes = { kept: 0, changed: 0, added: 0, removed: 0 }
  for (const e of monthEntries) {
    if (e.kind !== 'shift') continue
    const before = published.get(entryKey(e.employeeId, e.date))
    if (!before) changes.added++
    else if (before.brandId === e.brandId && before.processId === e.processId && before.shift === e.shift) changes.kept++
    else changes.changed++
  }
  for (const k of published.keys()) if (entryMap.get(k)?.kind !== 'shift') changes.removed++

  return {
    coverage,
    insights,
    violations: broken,
    metrics: {
      scopeEmployees: scopeStaff.length,
      candidates: candidates.length,
      employeesScheduled: scheduledIds.size,
      assignments: scoped.length,
      required: coverage.required,
      filled: coverage.filled,
      coverage: coverage.percent,
      shortage: coverage.shortage,
      overall: { required: overall.required, filled: overall.filled, coverage: overall.percent, shortage: overall.shortage },
      understaffedProcesses: understaffed.length,
      uncoveredDays: uncovered.size,
      unassignableEmployees: unassignable.length,
      idleEmployees: idleByEmployee.size,
      idleDays,
      conflicts: broken.length,
      workload: {
        employees: shiftCounts.length,
        min: shiftCounts.length ? Math.min(...shiftCounts) : 0,
        max: shiftCounts.length ? Math.max(...shiftCounts) : 0,
        average: Math.round(average * 10) / 10,
        stdDev: Math.round(stdDev * 10) / 10,
      },
      brandSwitches,
      changes,
    },
  }
}

/** Publishing is blocked only by genuine validation errors (entries that break a hard rule). */
export const hasBlockingIssues = (analysis: DraftAnalysis) => analysis.metrics.conflicts > 0
