/**
 * Dashboard service — aggregations over employees and operational data.
 * Employee-derived metrics take the live employee list as input so the
 * dashboard reacts immediately to directory changes.
 */
import type {
  ActivityItem,
  AppNotification,
  Brand,
  DayStatus,
  Employee,
  OperationalAlert,
  SchedulingConflict,
} from '@/types/domain'
import { COVERAGE_TARGET } from '@/lib/brands'
import { addDays, formatShortDate, toMonthKey } from '@/utils/date'
import { findProcess, getPods, getProcesses } from './catalogService'
import { averageCoverage, getCoverageMap, type BrandCoverage } from './coverageService'
import { ACTIVITY, ALERTS, ATTENDANCE_LAST_7_DAYS, NOTIFICATIONS, SCHEDULING_CONFLICTS } from './demo/demoData'
import { employeeService } from './employeeService'
import { rosterPlanService } from './rosterPlanService'
import { getTodayStatus } from './rosterService'
import { validateRoster } from './rosterValidation'
import { monthDates, shiftMonthKey } from '@/lib/roster'

/**
 * Operational alerts: a live coverage alert for the brand with the largest
 * shortfall (if any brand is below target), followed by the standing alerts.
 */
export function getAlerts(brands: Brand[], coverage: Map<string, BrandCoverage>): OperationalAlert[] {
  const below = brands
    .map((b) => ({ brand: b, cov: coverage.get(b.id) }))
    .filter((x): x is { brand: Brand; cov: BrandCoverage } => !!x.cov && x.cov.percent !== null && x.cov.percent < COVERAGE_TARGET)
    .sort((a, b) => a.cov.percent! - b.cov.percent!)
  if (below.length === 0) return ALERTS

  const { brand, cov } = below[0]
  const firstGap = cov.gaps.find((g) => g.processId)
  const worst = [...cov.processes].sort((a, b) => (a.percent ?? 100) - (b.percent ?? 100))[0]
  const worstName = worst ? (findProcess(worst.processId)?.name ?? worst.processId) : '—'
  const alert: OperationalAlert = {
    id: `AL-coverage-${brand.id}`,
    category: 'coverage',
    severity: cov.percent! < COVERAGE_TARGET - 10 ? 'critical' : 'high',
    title: `Coverage gap · ${brand.name}`,
    summary: `Forecast coverage is ${cov.percent}%, below the ${COVERAGE_TARGET}% target${below.length > 1 ? ` (${below.length} brands below target)` : ''}.`,
    details: [
      { label: 'Brand', value: `${brand.name} (${brand.id})` },
      { label: 'Weakest process', value: worst ? `${worstName} · ${worst.percent ?? 0}%` : '—' },
      { label: 'Gap days (14 days)', value: String(new Set(cov.gaps.map((g) => g.date)).size) },
      { label: 'Next gap', value: firstGap ? formatShortDate(firstGap.date) : '—' },
    ],
    recommendation: worst
      ? `Assign ${Math.max(1, worst.recommended - worst.assigned.length)} more ${worstName}-trained employee${worst.recommended - worst.assigned.length > 1 ? 's' : ''} to ${brand.name}, or cross-skill someone from a brand above target.`
      : `Review ${brand.name}'s staffing.`,
    actionLabel: 'Open coverage',
    actionPath: `/brands/${brand.id}?tab=coverage`,
  }
  return [alert, ...ALERTS]
}
export const getActivity = (): ActivityItem[] => ACTIVITY
export const getNotifications = (): AppNotification[] => NOTIFICATIONS
export const getSchedulingConflicts = (): SchedulingConflict[] => SCHEDULING_CONFLICTS

/** Lookup against the live employee store. */
export const findEmployee = (id: string) => employeeService.getById(id)

/** Employees in the active workforce (excludes inactive / former staff). */
export const getWorkforce = (employees: Employee[]) => employees.filter((e) => e.status !== 'inactive')

/* ------------------------------ Aggregations ------------------------------ */

export interface DashboardSummary {
  totalEmployees: number
  newJoinersThisMonth: number
  activeBrands: number
  processCount: number
  operationalPods: number
  avgPodSize: number
  coveragePercent: number
  brandsOnTarget: number
  conflicts: number
}

export function getDashboardSummary(employees: Employee[], brands: Brand[], coverage: Map<string, BrandCoverage>): DashboardSummary {
  const workforce = getWorkforce(employees)
  const tracked = [...coverage.values()].filter((c) => c.tracked)
  const pods = getPods().filter((p) => p.status === 'active')
  const monthPrefix = toMonthKey(new Date())
  return {
    totalEmployees: workforce.length,
    newJoinersThisMonth: workforce.filter((e) => e.joiningDate.startsWith(monthPrefix)).length,
    activeBrands: brands.filter((b) => b.status !== 'paused').length,
    processCount: getProcesses().filter((p) => p.status === 'active').length,
    operationalPods: pods.length,
    avgPodSize: pods.length ? Math.round(workforce.filter((e) => pods.some((p) => p.id === e.podId)).length / pods.length) : 0,
    coveragePercent: averageCoverage(tracked) ?? 100,
    brandsOnTarget: tracked.filter((c) => c.onTarget).length,
    conflicts: countRosterConflicts(monthPrefix, employees, brands),
  }
}

/** Entries in a month's saved roster that break a hard rule (same check that gates publishing). */
export function countRosterConflicts(month: string, employees: Employee[], brands: Brand[]): number {
  const plans = rosterPlanService.list()
  const entries = plans[month]?.entries
  if (!entries?.length) return 0
  const before = monthDates(shiftMonthKey(month, -1)).at(-1)
  const after = monthDates(shiftMonthKey(month, 1))[0]
  const adjacent = [
    ...(plans[shiftMonthKey(month, -1)]?.entries ?? []).filter((e) => e.date === before),
    ...(plans[shiftMonthKey(month, 1)]?.entries ?? []).filter((e) => e.date === after),
  ]
  const violations = validateRoster(month, entries, employees, { brands: new Map(brands.map((b) => [b.id, b])) }, { adjacent })
  return new Set(violations.map((v) => v.entry)).size
}

export function countPendingLeaves(leaves: Array<{ status: string }>): number {
  return leaves.filter((l) => l.status === 'pending').length
}

export interface PodAllocation {
  podId: string
  name: string
  color: string
  value: number
}

export function getWorkforceAllocation(employees: Employee[]): PodAllocation[] {
  const workforce = getWorkforce(employees)
  return getPods().map((pod) => ({
    podId: pod.id,
    name: pod.name,
    color: pod.color,
    value: workforce.filter((e) => e.podId === pod.id).length,
  }))
}

/** One row per process, one numeric column per pod name (for stacked bars). */
export type ProcessDistributionRow = { process: string } & Record<string, number | string>

/** Headcount by *primary* process (first assigned process), stacked by pod. */
export function getProcessDistribution(employees: Employee[]): ProcessDistributionRow[] {
  const workforce = getWorkforce(employees)
  return getProcesses().map((proc) => {
    const row: ProcessDistributionRow = { process: proc.shortName }
    for (const pod of getPods()) {
      row[pod.name] = workforce.filter((e) => e.processIds[0] === proc.id && e.podId === pod.id).length
    }
    return row
  })
}

export interface AttendancePoint {
  day: string
  date: string
  scheduled: number
  present: number
  rate: number
}

export function getWeeklyAttendance(today = new Date()): AttendancePoint[] {
  const total = ATTENDANCE_LAST_7_DAYS.length
  return ATTENDANCE_LAST_7_DAYS.map((point, i) => {
    const date = addDays(today, i - (total - 1))
    return {
      day: i === total - 1 ? 'Today' : date.toLocaleDateString('en-IN', { weekday: 'short' }),
      date: date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }),
      ...point,
      rate: Math.round((point.present / point.scheduled) * 100),
    }
  })
}

export interface BrandCoveragePoint {
  id: string
  name: string
  coverage: number
  targetCoverage: number
}

/** Forecast coverage per tracked (non-paused) brand, best first. */
export function getBrandCoverage(brands: Brand[], coverage: Map<string, BrandCoverage>): BrandCoveragePoint[] {
  return brands
    .flatMap((b) => {
      const percent = coverage.get(b.id)?.percent
      return percent === null || percent === undefined ? [] : [{ id: b.id, name: b.name, coverage: Math.round(percent), targetCoverage: COVERAGE_TARGET }]
    })
    .sort((a, b) => b.coverage - a.coverage)
}

export { getCoverageMap }

/** Today's availability, derived from each employee's roster for today. */
export function getAvailabilityByStatus(employees: Employee[]): Record<DayStatus, Employee[]> {
  const groups: Record<DayStatus, Employee[]> = { working: [], weekly_off: [], leave: [], holiday: [] }
  for (const e of employees) {
    const status = getTodayStatus(e)
    if (status) groups[status].push(e)
  }
  return groups
}
