/**
 * Workforce analytics — pure aggregations over live employees, brands,
 * processes, pods, leave requests and the saved rosters.
 *
 * Attendance is the planned/recorded day status from `getRosterDay`
 * (the same source as employee profiles): present = worked a rostered day,
 * absent = unplanned absence, leave = approved leave. Days after today count
 * as "scheduled", not present.
 */
import { brandIdsOf } from '@/lib/assignments'
import { COVERAGE_TARGET } from '@/lib/brands'
import type { Brand, Employee, LeaveRequest, LeaveTypeConfig, Pod, Process, ShiftId } from '@/types/domain'
import { addDays, parseIsoDate, toIsoDate } from '@/utils/date'
import { averageCoverage, getCoverageMap, type ProcessHealth } from './coverageService'
import { countWorkingDays } from './leaveService'
import { getRosterDay, startOfToday } from './rosterService'

/* --------------------------------- Filters -------------------------------- */

export interface AnalyticsFilters {
  /** Inclusive ISO dates. */
  from: string
  to: string
  podId: string
  brandId: string
  processId: string
}

export type RangePreset = '7d' | '30d' | '3m' | 'custom'

export const RANGE_PRESETS: ReadonlyArray<{ value: RangePreset; label: string }> = [
  { value: '7d', label: '7 days' },
  { value: '30d', label: '30 days' },
  { value: '3m', label: '3 months' },
  { value: 'custom', label: 'Custom' },
]

/** Range ending today for a preset. */
export function presetRange(preset: Exclude<RangePreset, 'custom'>, today = startOfToday()): { from: string; to: string } {
  const to = toIsoDate(today)
  const from =
    preset === '7d'
      ? toIsoDate(addDays(today, -6))
      : preset === '30d'
        ? toIsoDate(addDays(today, -29))
        : toIsoDate(new Date(today.getFullYear(), today.getMonth() - 3, today.getDate() + 1))
  return { from, to }
}

export const MAX_RANGE_DAYS = 366

/** Validation message for a custom range (null = valid). */
export function rangeError(from: string, to: string): string | null {
  if (!from || !to) return 'Choose a start and an end date.'
  if (to < from) return 'The end date must be on or after the start date.'
  const days = Math.round((parseIsoDate(to).getTime() - parseIsoDate(from).getTime()) / 86_400_000) + 1
  if (days > MAX_RANGE_DAYS) return `Choose a range of at most ${MAX_RANGE_DAYS} days.`
  return null
}

export const datesBetween = (from: string, to: string): string[] => {
  const out: string[] = []
  for (let d = parseIsoDate(from), end = parseIsoDate(to); d <= end; d = addDays(d, 1)) out.push(toIsoDate(d))
  return out
}

/** Employees matching the pod / brand / process filters (every employment status). */
export function filterEmployees(employees: Employee[], f: Pick<AnalyticsFilters, 'podId' | 'brandId' | 'processId'>): Employee[] {
  return employees.filter(
    (e) =>
      (!f.podId || e.podId === f.podId) &&
      (!f.brandId || e.assignments.some((a) => a.brandId === f.brandId && (!f.processId || a.processIds.includes(f.processId)))) &&
      (!f.processId || e.processIds.includes(f.processId) || e.assignments.some((a) => a.processIds.includes(f.processId))),
  )
}

/** Brands matching the filters. */
export function filterBrands(brands: Brand[], f: Pick<AnalyticsFilters, 'podId' | 'brandId' | 'processId'>): Brand[] {
  return brands.filter((b) => (!f.podId || b.podId === f.podId) && (!f.brandId || b.id === f.brandId) && (!f.processId || b.processes.some((r) => r.processId === f.processId)))
}

/* ------------------------------- Attendance ------------------------------- */

export interface AttendancePoint {
  /** ISO date of the bucket start. */
  date: string
  label: string
  present: number
  absent: number
  leave: number
  /** Future rostered days (not yet attended). */
  scheduled: number
  weeklyOff: number
  /** Present ÷ (present + absent), % (null when nothing elapsed). */
  rate: number | null
}

interface DayTotals {
  present: number
  absent: number
  leave: number
  scheduled: number
  weeklyOff: number
  holiday: number
  /** Working days with a brand assignment. */
  assigned: number
}

const emptyTotals = (): DayTotals => ({ present: 0, absent: 0, leave: 0, scheduled: 0, weeklyOff: 0, holiday: 0, assigned: 0 })
const rateOf = (present: number, absent: number) => (present + absent ? Math.round((present / (present + absent)) * 1000) / 10 : null)

/** Per-day totals over the employees (one `getRosterDay` per person-day). */
function dailyTotals(employees: Employee[], dates: string[], today = startOfToday()): Map<string, DayTotals> {
  const todayIso = toIsoDate(today)
  const out = new Map<string, DayTotals>()
  for (const iso of dates) {
    const t = emptyTotals()
    const date = parseIsoDate(iso)
    for (const e of employees) {
      const day = getRosterDay(e, date, today)
      switch (day.status) {
        case 'working':
          if (iso < todayIso) t.present++
          else t.scheduled++
          if (day.brandId) t.assigned++
          break
        case 'absent':
          t.absent++
          break
        case 'leave':
          t.leave++
          break
        case 'weekly_off':
          t.weeklyOff++
          break
        case 'holiday':
          t.holiday++
          break
      }
    }
    out.set(iso, t)
  }
  return out
}

const shortLabel = (iso: string) => parseIsoDate(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })

/** Daily series, or weekly buckets (Mon–Sun) for ranges longer than 45 days. */
function toSeries(totals: Map<string, DayTotals>): AttendancePoint[] {
  const dates = [...totals.keys()]
  const weekly = dates.length > 45
  const buckets = new Map<string, { label: string; t: DayTotals }>()
  for (const iso of dates) {
    const d = parseIsoDate(iso)
    const start = weekly ? toIsoDate(addDays(d, -((d.getDay() + 6) % 7))) : iso
    const key = start < dates[0] ? dates[0] : start
    const bucket = buckets.get(key) ?? { label: weekly ? `Wk of ${shortLabel(key)}` : shortLabel(iso), t: emptyTotals() }
    const t = totals.get(iso)!
    for (const k of Object.keys(t) as Array<keyof DayTotals>) bucket.t[k] += t[k]
    buckets.set(key, bucket)
  }
  return [...buckets].map(([date, { label, t }]) => ({
    date,
    label,
    present: t.present,
    absent: t.absent,
    leave: t.leave,
    scheduled: t.scheduled,
    weeklyOff: t.weeklyOff,
    rate: rateOf(t.present, t.absent),
  }))
}

export interface MonthlyAttendance {
  month: string
  label: string
  present: number
  absent: number
  leave: number
  rate: number | null
  /** Rostered capacity used (assigned ÷ capacity), %. */
  utilisation: number | null
}

/** The 6 months ending with the month of `to` (future days are excluded from attendance). */
export function monthlyAttendance(employees: Employee[], to: string, months = 6, today = startOfToday()): MonthlyAttendance[] {
  const end = parseIsoDate(to)
  const out: MonthlyAttendance[] = []
  for (let i = months - 1; i >= 0; i--) {
    const first = new Date(end.getFullYear(), end.getMonth() - i, 1)
    const last = new Date(first.getFullYear(), first.getMonth() + 1, 0)
    const totals = dailyTotals(employees, datesBetween(toIsoDate(first), toIsoDate(last)), today)
    const sum = emptyTotals()
    for (const t of totals.values()) for (const k of Object.keys(t) as Array<keyof DayTotals>) sum[k] += t[k]
    const capacity = sum.present + sum.absent + sum.leave + sum.scheduled
    out.push({
      month: toIsoDate(first).slice(0, 7),
      label: first.toLocaleDateString('en-IN', { month: 'short', year: '2-digit' }),
      present: sum.present,
      absent: sum.absent,
      leave: sum.leave,
      rate: rateOf(sum.present, sum.absent),
      utilisation: capacity ? Math.round((sum.assigned / capacity) * 1000) / 10 : null,
    })
  }
  return out
}

/* ------------------------------ Distribution ------------------------------ */

export interface Slice {
  id: string
  name: string
  value: number
  color: string
}

const SHIFT_COLORS: Record<ShiftId, string> = { morning: '#38bdf8', general: '#818cf8', evening: '#c084fc', night: '#6366f1' }

export interface Distribution {
  byPod: Slice[]
  byBrand: Slice[]
  byProcess: Slice[]
  byShift: Slice[]
}

/** Headcount by pod, brand (mapped people), process (trained people) and shift — active workforce only. */
export function distribution(employees: Employee[], pods: Pod[], brands: Brand[], processes: Process[], f: Pick<AnalyticsFilters, 'brandId' | 'processId'>): Distribution {
  const workforce = employees.filter((e) => e.status !== 'inactive')
  const count = <T extends { id: string; name: string; color: string }>(items: T[], has: (e: Employee, id: string) => boolean): Slice[] =>
    items
      .map((x) => ({ id: x.id, name: x.name, color: x.color, value: workforce.filter((e) => has(e, x.id)).length }))
      .filter((s) => s.value > 0)
      .sort((a, b) => b.value - a.value)
  return {
    byPod: count(pods, (e, id) => e.podId === id),
    byBrand: count(
      brands.filter((b) => !f.brandId || b.id === f.brandId),
      (e, id) => brandIdsOf(e).includes(id),
    ),
    byProcess: count(
      processes.filter((p) => !f.processId || p.id === f.processId),
      (e, id) => e.processIds.includes(id),
    ),
    byShift: (Object.keys(SHIFT_COLORS) as ShiftId[])
      .map((s) => ({ id: s, name: s[0].toUpperCase() + s.slice(1), color: SHIFT_COLORS[s], value: workforce.filter((e) => e.shift === s).length }))
      .filter((s) => s.value > 0),
  }
}

/* -------------------------------- Coverage -------------------------------- */

export interface UnderstaffedProcess {
  brandId: string
  brandName: string
  processId: string
  processName: string
  percent: number | null
  assigned: number
  recommended: number
  gapDays: number
  health: ProcessHealth
}

export interface CoverageAnalytics {
  /** Average forecast coverage of tracked brands (next 14 days), %. */
  average: number | null
  target: number
  brands: Array<{ id: string; name: string; color: string; percent: number; onTarget: boolean }>
  understaffed: UnderstaffedProcess[]
  trackedProcesses: number
}

export function coverageAnalytics(brands: Brand[], employees: Employee[], processes: Process[], processId: string): CoverageAnalytics {
  const tracked = brands.filter((b) => b.status !== 'paused')
  const map = getCoverageMap(tracked, employees)
  const processName = new Map(processes.map((p) => [p.id, p.name]))
  const understaffed: UnderstaffedProcess[] = []
  let trackedProcesses = 0
  for (const b of tracked) {
    const cov = map.get(b.id)
    if (!cov) continue
    for (const p of cov.processes) {
      if (p.inactive || (processId && p.processId !== processId)) continue
      trackedProcesses++
      if (p.health === 'understaffed' || p.health === 'unstaffed' || p.health === 'at_risk') {
        understaffed.push({
          brandId: b.id,
          brandName: b.name,
          processId: p.processId,
          processName: processName.get(p.processId) ?? p.processId,
          percent: p.percent,
          assigned: p.assigned.length,
          recommended: p.recommended,
          gapDays: p.gapDays,
          health: p.health,
        })
      }
    }
  }
  const severity: Record<ProcessHealth, number> = { unstaffed: 0, understaffed: 1, at_risk: 2, healthy: 3 }
  understaffed.sort((a, b) => severity[a.health] - severity[b.health] || (a.percent ?? 0) - (b.percent ?? 0))
  return {
    average: averageCoverage(map.values()),
    target: COVERAGE_TARGET,
    brands: tracked
      .flatMap((b) => {
        const percent = map.get(b.id)?.percent
        return percent === null || percent === undefined ? [] : [{ id: b.id, name: b.name, color: b.color, percent: Math.round(percent), onTarget: percent >= COVERAGE_TARGET }]
      })
      .sort((a, b) => a.percent - b.percent),
    understaffed,
    trackedProcesses,
  }
}

/* ---------------------------------- Leave --------------------------------- */

export interface LeaveAnalytics {
  requests: number
  approved: number
  pending: number
  rejected: number
  /** Approved working days inside the range. */
  approvedDays: number
  /** Average hours from request to decision (decided requests). */
  avgDecisionHours: number | null
  byType: Slice[]
  topEmployees: Array<{ id: string; name: string; days: number }>
}

/** Leave requests of the employees that overlap the range. */
export function leaveAnalytics(leaves: LeaveRequest[], employees: Employee[], types: LeaveTypeConfig[], from: string, to: string): LeaveAnalytics {
  const people = new Map(employees.map((e) => [e.id, e]))
  const inRange = leaves.filter((l) => people.has(l.employeeId) && l.startDate <= to && l.endDate >= from)
  const typeDays = new Map<string, number>()
  const personDays = new Map<string, number>()
  let approvedDays = 0
  let decisionHours = 0
  let decided = 0
  for (const l of inRange) {
    if (l.decidedAt && l.status !== 'pending') {
      decisionHours += Math.max(0, new Date(l.decidedAt).getTime() - new Date(l.requestedAt).getTime()) / 3_600_000
      decided++
    }
    if (l.status !== 'approved') continue
    const days = countWorkingDays(people.get(l.employeeId)!, l.startDate < from ? from : l.startDate, l.endDate > to ? to : l.endDate).days
    approvedDays += days
    typeDays.set(l.typeId, (typeDays.get(l.typeId) ?? 0) + days)
    personDays.set(l.employeeId, (personDays.get(l.employeeId) ?? 0) + days)
  }
  const typeById = new Map(types.map((t) => [t.id, t]))
  return {
    requests: inRange.length,
    approved: inRange.filter((l) => l.status === 'approved').length,
    pending: inRange.filter((l) => l.status === 'pending').length,
    rejected: inRange.filter((l) => l.status === 'rejected').length,
    approvedDays,
    avgDecisionHours: decided ? Math.round((decisionHours / decided) * 10) / 10 : null,
    byType: [...typeDays]
      .filter(([, v]) => v > 0)
      .map(([id, value]) => ({ id, name: typeById.get(id)?.name ?? id, color: typeById.get(id)?.color ?? '#94a3b8', value }))
      .sort((a, b) => b.value - a.value),
    topEmployees: [...personDays]
      .filter(([, d]) => d > 0)
      .map(([id, days]) => ({ id, name: people.get(id)!.name, days }))
      .sort((a, b) => b.days - a.days)
      .slice(0, 5),
  }
}

/* --------------------------------- Summary -------------------------------- */

export interface AnalyticsKpis {
  total: number
  active: number
  onLeaveStatus: number
  inactive: number
  newJoiners: number
  /** Average people absent (unplanned) or on leave per day in the range. */
  avgAbsentPerDay: number
  absentToday: number
  attendanceRate: number | null
  /** Person-days with a brand shift ÷ available person-days (excl. weekly offs/holidays), %. */
  utilisation: number | null
  presentDays: number
  absentDays: number
  leaveDays: number
}

export interface WorkforceAnalytics {
  kpis: AnalyticsKpis
  series: AttendancePoint[]
  /** True when the series is bucketed by week. */
  weekly: boolean
}

export function workforceAnalytics(allEmployees: Employee[], f: AnalyticsFilters, today = startOfToday()): WorkforceAnalytics {
  const employees = filterEmployees(allEmployees, f)
  const dates = datesBetween(f.from, f.to)
  const totals = dailyTotals(
    employees.filter((e) => e.status !== 'inactive'),
    dates,
    today,
  )
  const sum = emptyTotals()
  for (const t of totals.values()) for (const k of Object.keys(t) as Array<keyof DayTotals>) sum[k] += t[k]
  const capacity = sum.present + sum.absent + sum.leave + sum.scheduled
  const todayIso = toIsoDate(today)
  const todayTotals = dailyTotals(
    employees.filter((e) => e.status !== 'inactive'),
    [todayIso],
    today,
  ).get(todayIso)!
  return {
    weekly: dates.length > 45,
    series: toSeries(totals),
    kpis: {
      total: employees.length,
      active: employees.filter((e) => e.status === 'active' && e.joiningDate <= todayIso).length,
      onLeaveStatus: employees.filter((e) => e.status === 'on_leave').length,
      inactive: employees.filter((e) => e.status === 'inactive').length,
      newJoiners: employees.filter((e) => e.joiningDate >= f.from && e.joiningDate <= f.to).length,
      avgAbsentPerDay: dates.length ? Math.round(((sum.absent + sum.leave) / dates.length) * 10) / 10 : 0,
      absentToday: todayTotals.absent + todayTotals.leave,
      attendanceRate: rateOf(sum.present, sum.absent),
      utilisation: capacity ? Math.round((sum.assigned / capacity) * 1000) / 10 : null,
      presentDays: sum.present,
      absentDays: sum.absent,
      leaveDays: sum.leave,
    },
  }
}
