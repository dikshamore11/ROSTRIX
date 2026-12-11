/**
 * Report builders — each turns live app data into a flat table (columns +
 * rows) plus summary figures. The Reports page previews, sorts, exports
 * (CSV) and prints these tables; generated reports are logged to history.
 */
import { brandIdsOf } from '@/lib/assignments'
import { BRAND_STATUS, COVERAGE_TARGET } from '@/lib/brands'
import { CURRENT_APPROVER, LEAVE_STATUS } from '@/lib/leaves'
import { EMPLOYMENT_STATUS, formatWeeklyOff, SHIFTS } from '@/lib/workforce'
import type { ApprovalStatus, Brand, Employee, EmploymentStatus, LeaveRequest, LeaveTypeConfig, Pod, Process } from '@/types/domain'
import { formatMonthKey, parseIsoDate, toIsoDate } from '@/utils/date'
import type { CsvCell } from '@/utils/exportCsv'
import { datesBetween, filterEmployees, rangeError } from './analyticsService'
import { getCoverageMap } from './coverageService'
import { countWorkingDays } from './leaveService'
import { createPersistentStore } from './persistentStore'
import { reportHistoryCloud } from './reportHistoryCloud'
import { getMonthRoster, getRosterDay, startOfToday, summariseMonth } from './rosterService'

/* --------------------------------- Catalogue ------------------------------ */

export type ReportType = 'employees' | 'roster' | 'attendance' | 'leave' | 'brand_staffing' | 'process_staffing'
export type ReportPeriod = 'range' | 'month' | 'none'

export interface ReportDefinition {
  id: ReportType
  label: string
  description: string
  period: ReportPeriod
  /** Whether the report can be narrowed to one employee. */
  employeeFilter: boolean
  /** Status filter options (employment or approval status). */
  statuses?: ReadonlyArray<{ value: string; label: string }>
}

export const REPORT_TYPES: readonly ReportDefinition[] = [
  {
    id: 'employees',
    label: 'Employee directory',
    description: 'Every employee with pod, shift, status, brands and skills.',
    period: 'none',
    employeeFilter: true,
    statuses: (Object.keys(EMPLOYMENT_STATUS) as EmploymentStatus[]).map((s) => ({ value: s, label: EMPLOYMENT_STATUS[s].label })),
  },
  {
    id: 'roster',
    label: 'Monthly roster',
    description: 'Scheduled, worked, leave and off days per employee for a month.',
    period: 'month',
    employeeFilter: true,
  },
  {
    id: 'attendance',
    label: 'Attendance',
    description: 'Present, absent and leave days per employee with attendance rate.',
    period: 'range',
    employeeFilter: true,
  },
  {
    id: 'leave',
    label: 'Leave',
    description: 'Leave requests in the period with type, days and decision.',
    period: 'range',
    employeeFilter: true,
    statuses: (Object.keys(LEAVE_STATUS) as ApprovalStatus[]).map((s) => ({ value: s, label: LEAVE_STATUS[s].label })),
  },
  {
    id: 'brand_staffing',
    label: 'Brand staffing',
    description: 'Mapped headcount and 14-day coverage forecast for each brand.',
    period: 'none',
    employeeFilter: false,
  },
  {
    id: 'process_staffing',
    label: 'Process staffing',
    description: 'Required vs assigned staff for every brand process.',
    period: 'none',
    employeeFilter: false,
  },
]

export const reportDefinition = (type: ReportType) => REPORT_TYPES.find((r) => r.id === type)!

export interface ReportParams {
  type: ReportType
  from: string
  to: string
  /** yyyy-mm */
  month: string
  podId: string
  brandId: string
  processId: string
  /** One employee (reports with `employeeFilter`). */
  employeeId: string
  status: string
}

export function defaultReportParams(type: ReportType = 'employees', today = startOfToday()): ReportParams {
  const first = new Date(today.getFullYear(), today.getMonth(), 1)
  return { type, from: toIsoDate(first), to: toIsoDate(today), month: toIsoDate(first).slice(0, 7), podId: '', brandId: '', processId: '', employeeId: '', status: '' }
}

export function reportParamsError(p: ReportParams): string | null {
  const def = reportDefinition(p.type)
  if (def.period === 'range') return rangeError(p.from, p.to)
  if (def.period === 'month' && !/^\d{4}-(0[1-9]|1[0-2])$/.test(p.month)) return 'Choose a month.'
  return null
}

/* --------------------------------- Results -------------------------------- */

export type ColumnKind = 'text' | 'number' | 'percent' | 'date'

export interface ReportColumn {
  key: string
  label: string
  kind?: ColumnKind
}

export type ReportCell = string | number | null
export type ReportRow = { id: string; href?: string } & Record<string, ReportCell | undefined>

export interface ReportSummaryItem {
  label: string
  value: string
  hint?: string
}

export interface ReportChartDatum {
  name: string
  value: number
  color: string
}

export interface ReportChart {
  title: string
  unit: string
  data: ReportChartDatum[]
}

export interface ReportResult {
  title: string
  /** Period / filter description shown under the title and in exports. */
  scope: string
  columns: ReportColumn[]
  rows: ReportRow[]
  summary: ReportSummaryItem[]
  /** Visual breakdown shown above the preview table. */
  chart: ReportChart
}

export interface ReportData {
  employees: Employee[]
  brands: Brand[]
  processes: Process[]
  pods: Pod[]
  leaves: LeaveRequest[]
  leaveTypes: LeaveTypeConfig[]
}

const pct = (part: number, whole: number) => (whole ? Math.round((part / whole) * 1000) / 10 : null)
const fmtPct = (v: number | null) => (v === null ? '—' : `${v}%`)
const sum = <T>(rows: T[], f: (r: T) => number) => rows.reduce((s, r) => s + f(r), 0)

function lookups(d: ReportData) {
  const pod = new Map(d.pods.map((p) => [p.id, p.name]))
  const brand = new Map(d.brands.map((b) => [b.id, b.name]))
  const process = new Map(d.processes.map((p) => [p.id, p.name]))
  return {
    pod: (id: string) => pod.get(id) ?? '—',
    brand: (id: string) => brand.get(id) ?? id,
    process: (id: string) => process.get(id) ?? id,
  }
}

function scopeText(p: ReportParams, d: ReportData): string {
  const def = reportDefinition(p.type)
  const l = lookups(d)
  const parts: string[] = []
  if (def.period === 'range') parts.push(`${p.from} to ${p.to}`)
  if (def.period === 'month') parts.push(formatMonthKey(p.month))
  if (p.podId) parts.push(`Pod: ${l.pod(p.podId)}`)
  if (p.brandId) parts.push(`Brand: ${l.brand(p.brandId)}`)
  if (p.processId) parts.push(`Process: ${l.process(p.processId)}`)
  if (p.employeeId && def.employeeFilter) parts.push(`Employee: ${d.employees.find((e) => e.id === p.employeeId)?.name ?? p.employeeId}`)
  if (p.status) parts.push(`Status: ${def.statuses?.find((s) => s.value === p.status)?.label ?? p.status}`)
  return parts.length ? parts.join(' · ') : 'All records'
}

/* -------------------------------- Builders -------------------------------- */

/** Employees matching the pod / brand / process filters and, where supported, one employee. */
function scopedEmployees(p: ReportParams, d: ReportData): Employee[] {
  const list = filterEmployees(d.employees, p)
  return p.employeeId && reportDefinition(p.type).employeeFilter ? list.filter((e) => e.id === p.employeeId) : list
}

const PALETTE = ['#8b5cf6', '#6366f1', '#0ea5e9', '#14b8a6', '#f472b6', '#a78bfa', '#38bdf8', '#34d399', '#fb7185', '#818cf8']

/** Groups rows by a key and counts or sums them (largest first, top 10). */
function groupChart<T>(items: T[], key: (x: T) => string, color: (k: string, i: number) => string, value: (x: T) => number = () => 1): ReportChartDatum[] {
  const totals = new Map<string, number>()
  for (const x of items) totals.set(key(x), (totals.get(key(x)) ?? 0) + value(x))
  return [...totals]
    .filter(([, v]) => v > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([name, v], i) => ({ name, value: Math.round(v * 10) / 10, color: color(name, i) }))
}

function employeesReport(p: ReportParams, d: ReportData): Omit<ReportResult, 'title' | 'scope'> {
  const l = lookups(d)
  const people = scopedEmployees(p, d).filter((e) => !p.status || e.status === p.status)
  const rows: ReportRow[] = people.map((e) => ({
    id: e.id,
    href: `/employees/${e.id}`,
    code: e.id,
    name: e.name,
    designation: e.designation,
    pod: l.pod(e.podId),
    shift: SHIFTS[e.shift].label,
    status: EMPLOYMENT_STATUS[e.status].label,
    joined: e.joiningDate,
    brands: brandIdsOf(e).map(l.brand).join(', ') || '—',
    processes: e.processIds.map(l.process).join(', ') || '—',
    weeklyOff: formatWeeklyOff(e.weeklyOff),
  }))
  return {
    columns: [
      { key: 'code', label: 'ID' },
      { key: 'name', label: 'Name' },
      { key: 'designation', label: 'Designation' },
      { key: 'pod', label: 'Pod' },
      { key: 'shift', label: 'Shift' },
      { key: 'status', label: 'Status' },
      { key: 'joined', label: 'Joined', kind: 'date' },
      { key: 'brands', label: 'Brands' },
      { key: 'processes', label: 'Processes' },
      { key: 'weeklyOff', label: 'Weekly off' },
    ],
    chart: {
      title: 'Headcount by pod',
      unit: 'people',
      data: groupChart(people, (e) => l.pod(e.podId), (name, i) => d.pods.find((x) => x.name === name)?.color ?? PALETTE[i % PALETTE.length]),
    },
    rows,
    summary: [
      { label: 'Employees', value: String(people.length) },
      { label: 'Active', value: String(people.filter((e) => e.status === 'active').length) },
      { label: 'On leave', value: String(people.filter((e) => e.status === 'on_leave').length) },
      { label: 'Unassigned to a brand', value: String(people.filter((e) => e.status !== 'inactive' && e.assignments.length === 0).length) },
    ],
  }
}

function rosterReport(p: ReportParams, d: ReportData): Omit<ReportResult, 'title' | 'scope'> {
  const l = lookups(d)
  const [y, m] = p.month.split('-').map(Number)
  const people = scopedEmployees(p, d).filter((e) => e.status !== 'inactive')
  const rows: ReportRow[] = people.map((e) => {
    const s = summariseMonth(getMonthRoster(e, y, m - 1))
    const brands = Object.entries(s.shiftsByBrand)
      .sort((a, b) => b[1] - a[1])
      .map(([id, n]) => `${l.brand(id)} (${n})`)
      .join(', ')
    return {
      id: e.id,
      href: `/employees/${e.id}`,
      name: e.name,
      pod: l.pod(e.podId),
      shift: SHIFTS[e.shift].label,
      scheduled: s.scheduled,
      worked: s.worked,
      upcoming: s.upcomingShifts,
      absent: s.absent,
      leave: s.leave,
      weeklyOff: s.weeklyOff,
      holidays: s.holidays,
      rate: s.attendanceRate,
      brands: brands || '—',
    }
  })
  const scheduled = sum(rows, (r) => Number(r.scheduled))
  const worked = sum(rows, (r) => Number(r.worked))
  const absent = sum(rows, (r) => Number(r.absent))
  return {
    columns: [
      { key: 'name', label: 'Employee' },
      { key: 'pod', label: 'Pod' },
      { key: 'shift', label: 'Shift' },
      { key: 'scheduled', label: 'Scheduled', kind: 'number' },
      { key: 'worked', label: 'Worked', kind: 'number' },
      { key: 'upcoming', label: 'Upcoming', kind: 'number' },
      { key: 'absent', label: 'Absent', kind: 'number' },
      { key: 'leave', label: 'Leave', kind: 'number' },
      { key: 'weeklyOff', label: 'Weekly off', kind: 'number' },
      { key: 'holidays', label: 'Holidays', kind: 'number' },
      { key: 'rate', label: 'Attendance', kind: 'percent' },
      { key: 'brands', label: 'Brand shifts' },
    ],
    chart: {
      title: 'Planned days by type',
      unit: 'days',
      data: [
        { name: 'Worked', value: worked, color: '#8b5cf6' },
        { name: 'Upcoming', value: sum(rows, (r) => Number(r.upcoming)), color: '#c4b5fd' },
        { name: 'Absent', value: absent, color: '#fb7185' },
        { name: 'Leave', value: sum(rows, (r) => Number(r.leave)), color: '#38bdf8' },
        { name: 'Weekly off', value: sum(rows, (r) => Number(r.weeklyOff)), color: '#34d399' },
        { name: 'Holidays', value: sum(rows, (r) => Number(r.holidays)), color: '#fbbf24' },
      ].filter((x) => x.value > 0),
    },
    rows,
    summary: [
      { label: 'Employees rostered', value: String(rows.length) },
      { label: 'Scheduled shifts', value: String(scheduled) },
      { label: 'Leave days', value: String(sum(rows, (r) => Number(r.leave))) },
      { label: 'Attendance rate', value: fmtPct(pct(worked, worked + absent)), hint: 'Elapsed days only' },
    ],
  }
}

function attendanceReport(p: ReportParams, d: ReportData): Omit<ReportResult, 'title' | 'scope'> {
  const l = lookups(d)
  const today = startOfToday()
  const todayIso = toIsoDate(today)
  const dates = datesBetween(p.from, p.to).map((iso) => ({ iso, date: parseIsoDate(iso) }))
  const people = scopedEmployees(p, d).filter((e) => e.status !== 'inactive')
  const rows: ReportRow[] = people.map((e) => {
    const t = { present: 0, absent: 0, leave: 0, scheduled: 0, weeklyOff: 0, holiday: 0 }
    for (const { iso, date } of dates) {
      const s = getRosterDay(e, date, today).status
      if (s === 'working') {
        if (iso < todayIso) t.present++
        else t.scheduled++
      } else if (s === 'absent') t.absent++
      else if (s === 'leave') t.leave++
      else if (s === 'weekly_off') t.weeklyOff++
      else if (s === 'holiday') t.holiday++
    }
    return { id: e.id, href: `/employees/${e.id}`, name: e.name, pod: l.pod(e.podId), ...t, rate: pct(t.present, t.present + t.absent) }
  })
  const present = sum(rows, (r) => Number(r.present))
  const absent = sum(rows, (r) => Number(r.absent))
  return {
    columns: [
      { key: 'name', label: 'Employee' },
      { key: 'pod', label: 'Pod' },
      { key: 'present', label: 'Present', kind: 'number' },
      { key: 'absent', label: 'Absent', kind: 'number' },
      { key: 'leave', label: 'Leave', kind: 'number' },
      { key: 'scheduled', label: 'Upcoming', kind: 'number' },
      { key: 'weeklyOff', label: 'Weekly off', kind: 'number' },
      { key: 'holiday', label: 'Holidays', kind: 'number' },
      { key: 'rate', label: 'Attendance', kind: 'percent' },
    ],
    chart: {
      title: 'Person-days by status',
      unit: 'days',
      data: [
        { name: 'Present', value: present, color: '#8b5cf6' },
        { name: 'Absent', value: absent, color: '#fb7185' },
        { name: 'Leave', value: sum(rows, (r) => Number(r.leave)), color: '#38bdf8' },
        { name: 'Upcoming', value: sum(rows, (r) => Number(r.scheduled)), color: '#c4b5fd' },
        { name: 'Weekly off', value: sum(rows, (r) => Number(r.weeklyOff)), color: '#34d399' },
      ].filter((x) => x.value > 0),
    },
    rows,
    summary: [
      { label: 'Present days', value: String(present) },
      { label: 'Absent days', value: String(absent) },
      { label: 'Leave days', value: String(sum(rows, (r) => Number(r.leave))) },
      { label: 'Attendance rate', value: fmtPct(pct(present, present + absent)), hint: `${rows.filter((r) => r.rate !== null && Number(r.rate) < 90).length} below 90%` },
    ],
  }
}

function leaveReport(p: ReportParams, d: ReportData): Omit<ReportResult, 'title' | 'scope'> {
  const l = lookups(d)
  const people = new Map(scopedEmployees(p, d).map((e) => [e.id, e]))
  const types = new Map(d.leaveTypes.map((t) => [t.id, t.name]))
  const list = d.leaves.filter((r) => people.has(r.employeeId) && r.startDate <= p.to && r.endDate >= p.from && (!p.status || r.status === p.status))
  const rows: ReportRow[] = list.map((r) => {
    const e = people.get(r.employeeId)!
    return {
      id: r.id,
      href: `/employees/${e.id}`,
      name: e.name,
      pod: l.pod(e.podId),
      type: types.get(r.typeId) ?? r.typeId,
      start: r.startDate,
      end: r.endDate,
      days: r.days,
      inRange: countWorkingDays(e, r.startDate < p.from ? p.from : r.startDate, r.endDate > p.to ? p.to : r.endDate).days,
      status: LEAVE_STATUS[r.status].label,
      requested: r.requestedAt.slice(0, 10),
      decidedBy: r.decidedBy ?? '—',
    }
  })
  return {
    columns: [
      { key: 'name', label: 'Employee' },
      { key: 'pod', label: 'Pod' },
      { key: 'type', label: 'Type' },
      { key: 'start', label: 'From', kind: 'date' },
      { key: 'end', label: 'To', kind: 'date' },
      { key: 'days', label: 'Days', kind: 'number' },
      { key: 'inRange', label: 'Days in period', kind: 'number' },
      { key: 'status', label: 'Status' },
      { key: 'requested', label: 'Requested', kind: 'date' },
      { key: 'decidedBy', label: 'Decided by' },
    ],
    chart: {
      title: 'Days in period by leave type',
      unit: 'days',
      data: groupChart(
        rows,
        (r) => String(r.type),
        (name, i) => d.leaveTypes.find((t) => t.name === name)?.color ?? PALETTE[i % PALETTE.length],
        (r) => Number(r.inRange),
      ),
    },
    rows,
    summary: [
      { label: 'Requests', value: String(list.length) },
      { label: 'Approved', value: String(list.filter((r) => r.status === 'approved').length) },
      { label: 'Pending', value: String(list.filter((r) => r.status === 'pending').length) },
      { label: 'Approved days in period', value: String(sum(rows, (r) => (r.status === LEAVE_STATUS.approved.label ? Number(r.inRange) : 0))) },
    ],
  }
}

function scopedBrands(p: ReportParams, d: ReportData) {
  return d.brands.filter((b) => (!p.podId || b.podId === p.podId) && (!p.brandId || b.id === p.brandId) && (!p.processId || b.processes.some((r) => r.processId === p.processId)))
}

function brandStaffingReport(p: ReportParams, d: ReportData): Omit<ReportResult, 'title' | 'scope'> {
  const l = lookups(d)
  const brands = scopedBrands(p, d)
  const map = getCoverageMap(brands, d.employees)
  const rows: ReportRow[] = brands.map((b) => {
    const c = map.get(b.id)
    return {
      id: b.id,
      href: `/brands/${b.id}`,
      name: b.name,
      pod: l.pod(b.podId),
      status: BRAND_STATUS[b.status].label,
      processes: b.processes.length,
      assigned: c?.assignedCount ?? 0,
      minDaily: b.minDailyCoverage,
      coverage: c?.percent ?? null,
      understaffed: c?.understaffed.length ?? 0,
      gapDays: c ? new Set(c.gaps.map((g) => g.date)).size : 0,
    }
  })
  const tracked = rows.filter((r) => r.coverage !== null)
  return {
    columns: [
      { key: 'name', label: 'Brand' },
      { key: 'pod', label: 'Pod' },
      { key: 'status', label: 'Status' },
      { key: 'processes', label: 'Processes', kind: 'number' },
      { key: 'assigned', label: 'Assigned staff', kind: 'number' },
      { key: 'minDaily', label: 'Min. daily', kind: 'number' },
      { key: 'coverage', label: 'Coverage', kind: 'percent' },
      { key: 'understaffed', label: 'Understaffed processes', kind: 'number' },
      { key: 'gapDays', label: 'Gap days (14d)', kind: 'number' },
    ],
    chart: {
      title: 'Coverage by brand',
      unit: '%',
      data: tracked
        .map((r) => ({ name: String(r.name), value: Number(r.coverage), color: Number(r.coverage) >= COVERAGE_TARGET ? '#8b5cf6' : Number(r.coverage) >= COVERAGE_TARGET - 10 ? '#fbbf24' : '#fb7185' }))
        .sort((a, b) => a.value - b.value)
        .slice(0, 12),
    },
    rows,
    summary: [
      { label: 'Brands', value: String(rows.length) },
      {
        label: 'Average coverage',
        value: fmtPct(tracked.length ? Math.round((sum(tracked, (r) => Number(r.coverage)) / tracked.length) * 10) / 10 : null),
        hint: `Target ${COVERAGE_TARGET}%`,
      },
      { label: 'On target', value: `${tracked.filter((r) => Number(r.coverage) >= COVERAGE_TARGET).length}/${tracked.length}` },
      { label: 'Understaffed processes', value: String(sum(rows, (r) => Number(r.understaffed))) },
    ],
  }
}

const HEALTH_LABEL = { healthy: 'Healthy', at_risk: 'At risk', understaffed: 'Understaffed', unstaffed: 'Unstaffed' } as const

function processStaffingReport(p: ReportParams, d: ReportData): Omit<ReportResult, 'title' | 'scope'> {
  const l = lookups(d)
  const brands = scopedBrands(p, d)
  const map = getCoverageMap(brands, d.employees)
  const rows: ReportRow[] = brands.flatMap((b) =>
    (map.get(b.id)?.processes ?? [])
      .filter((c) => !p.processId || c.processId === p.processId)
      .map((c) => ({
        id: `${b.id}:${c.processId}`,
        href: `/brands/${b.id}`,
        process: l.process(c.processId),
        brand: b.name,
        pod: l.pod(b.podId),
        minStaff: c.minStaff,
        recommended: c.recommended,
        assigned: c.assigned.length,
        shortfall: Math.max(0, c.recommended - c.assigned.length),
        coverage: c.percent,
        health: c.inactive ? 'Inactive' : b.status === 'paused' ? 'Paused' : HEALTH_LABEL[c.health],
      })),
  )
  const active = rows.filter((r) => r.health !== 'Inactive' && r.health !== 'Paused')
  return {
    columns: [
      { key: 'process', label: 'Process' },
      { key: 'brand', label: 'Brand' },
      { key: 'pod', label: 'Pod' },
      { key: 'minStaff', label: 'Min. per day', kind: 'number' },
      { key: 'recommended', label: 'Recommended', kind: 'number' },
      { key: 'assigned', label: 'Assigned', kind: 'number' },
      { key: 'shortfall', label: 'Shortfall', kind: 'number' },
      { key: 'coverage', label: 'Coverage', kind: 'percent' },
      { key: 'health', label: 'Health' },
    ],
    chart: {
      title: 'Staff shortfall by process',
      unit: 'people',
      data: groupChart(
        active,
        (r) => String(r.process),
        (name, i) => d.processes.find((x) => x.name === name)?.color ?? PALETTE[i % PALETTE.length],
        (r) => Number(r.shortfall),
      ),
    },
    rows,
    summary: [
      { label: 'Brand processes', value: String(rows.length) },
      { label: 'Healthy', value: String(active.filter((r) => r.health === 'Healthy').length) },
      { label: 'Needs staff', value: String(active.filter((r) => r.health !== 'Healthy').length) },
      { label: 'Total shortfall', value: String(sum(active, (r) => Number(r.shortfall))), hint: 'People to hire or map' },
    ],
  }
}

const BUILDERS: Record<ReportType, (p: ReportParams, d: ReportData) => Omit<ReportResult, 'title' | 'scope'>> = {
  employees: employeesReport,
  roster: rosterReport,
  attendance: attendanceReport,
  leave: leaveReport,
  brand_staffing: brandStaffingReport,
  process_staffing: processStaffingReport,
}

export function buildReport(p: ReportParams, d: ReportData): ReportResult {
  return { title: reportDefinition(p.type).label + ' report', scope: scopeText(p, d), ...BUILDERS[p.type](p, d) }
}

/* -------------------------------- Formatting ------------------------------ */

export function formatCell(value: ReportCell | undefined, kind: ColumnKind = 'text'): string {
  if (value === null || value === undefined || value === '') return '—'
  if (kind === 'percent') return typeof value === 'number' ? `${value}%` : String(value)
  if (kind === 'date' && typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value))
    return parseIsoDate(value).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
  return String(value)
}

/** Compare two cells for sorting (nulls last, numbers numerically). */
export function compareCells(a: ReportCell | undefined, b: ReportCell | undefined): number {
  const empty = (v: unknown) => v === null || v === undefined || v === '' || v === '—'
  if (empty(a) || empty(b)) return empty(a) === empty(b) ? 0 : empty(a) ? 1 : -1
  if (typeof a === 'number' && typeof b === 'number') return a - b
  return String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: 'base' })
}

export function reportToCsv(r: ReportResult, organisation: string): CsvCell[][] {
  return [
    [r.title],
    [organisation, r.scope],
    [`Generated ${new Date().toLocaleString('en-IN')}`],
    [],
    ...r.summary.map((s) => [s.label, s.value]),
    [],
    r.columns.map((c) => c.label),
    ...r.rows.map((row) => r.columns.map((c) => row[c.key] ?? '')),
  ]
}

export const reportFilename = (p: ReportParams) => {
  const def = reportDefinition(p.type)
  const period = def.period === 'range' ? `-${p.from}-to-${p.to}` : def.period === 'month' ? `-${p.month}` : ''
  return `rostrix-${p.type.replace('_', '-')}${period}.csv`
}

/* --------------------------------- History -------------------------------- */

export type ReportAction = 'generated' | 'csv' | 'print'

export interface ReportHistoryEntry {
  id: string
  params: ReportParams
  title: string
  scope: string
  rows: number
  action: ReportAction
  createdAt: string
  /** Who generated it (profile name at the time). Missing on entries saved before this was recorded. */
  createdBy?: string
  status?: 'completed' | 'failed'
}

export const MAX_REPORT_HISTORY = 100

const isHistory = (v: unknown): v is ReportHistoryEntry[] =>
  Array.isArray(v) && v.every((e) => e && typeof e === 'object' && typeof e.id === 'string' && e.params && REPORT_TYPES.some((t) => t.id === e.params.type))

const historyStore = createPersistentStore<ReportHistoryEntry[]>('rostrix:report-history:v1', () => [], isHistory, (list) =>
  list.map((e) => ({ ...e, params: { ...defaultReportParams(e.params.type), ...e.params } })),
)

export const reportHistoryService = {
  get: historyStore.get,
  subscribe: historyStore.subscribe,
  add(params: ReportParams, result: ReportResult, action: ReportAction) {
    const entry: ReportHistoryEntry = {
      id: `RPT-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      params: { ...params },
      title: result.title,
      scope: result.scope,
      rows: result.rows.length,
      action,
      createdAt: new Date().toISOString(),
      createdBy: CURRENT_APPROVER,
      status: 'completed',
    }
    // Local first (instant, works offline), then the central database when configured.
    historyStore.set([entry, ...historyStore.get()].slice(0, MAX_REPORT_HISTORY))
    void reportHistoryCloud.push([entry])
    return entry
  },
  remove(id: string) {
    historyStore.set(historyStore.get().filter((e) => e.id !== id))
    void reportHistoryCloud.remove(id)
  },
  clear() {
    historyStore.set([])
    void reportHistoryCloud.clear()
  },
  /**
   * Loads the signed-in user's history from the database. Entries that exist
   * only in this browser are uploaded first, so local history is preserved.
   * No-op (history stays local) when the cloud isn't configured or usable.
   */
  async sync(): Promise<void> {
    const remote = await reportHistoryCloud.pull(MAX_REPORT_HISTORY)
    if (!remote) return
    const known = new Set(remote.map((e) => e.id))
    const localOnly = historyStore.get().filter((e) => !known.has(e.id))
    if (localOnly.length && !(await reportHistoryCloud.push(localOnly))) return
    const merged = [...remote, ...localOnly].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, MAX_REPORT_HISTORY)
    historyStore.set(merged)
  },
}

/* ------------------------------ History stats ------------------------------ */

export interface ReportActivityStats {
  total: number
  thisMonth: number
  exports: number
  byCategory: Record<ReportType, number>
  /** Reports per day for the last 14 days (oldest first). */
  daily: Array<{ date: string; label: string; count: number }>
  last: ReportHistoryEntry | null
}

export function reportActivity(history: ReportHistoryEntry[], now = new Date()): ReportActivityStats {
  const month = toIsoDate(now).slice(0, 7)
  const byCategory = Object.fromEntries(REPORT_TYPES.map((t) => [t.id, 0])) as Record<ReportType, number>
  const perDay = new Map<string, number>()
  for (const h of history) {
    byCategory[h.params.type]++
    const day = toIsoDate(new Date(h.createdAt))
    perDay.set(day, (perDay.get(day) ?? 0) + 1)
  }
  const daily = Array.from({ length: 14 }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 13 + i)
    const iso = toIsoDate(d)
    return { date: iso, label: d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }), count: perDay.get(iso) ?? 0 }
  })
  return {
    total: history.length,
    thisMonth: history.filter((h) => toIsoDate(new Date(h.createdAt)).slice(0, 7) === month).length,
    exports: history.filter((h) => h.action !== 'generated').length,
    byCategory,
    daily,
    last: history[0] ?? null,
  }
}

export type HistorySort = 'newest' | 'oldest' | 'category'

/** Search / filter / sort for the report history list. */
export function queryHistory(history: ReportHistoryEntry[], q: { search: string; type: ReportType | ''; action: ReportAction | ''; sort: HistorySort }): ReportHistoryEntry[] {
  const term = q.search.trim().toLowerCase()
  const list = history.filter(
    (h) => (!q.type || h.params.type === q.type) && (!q.action || h.action === q.action) && (!term || `${h.title} ${h.scope}`.toLowerCase().includes(term)),
  )
  const byDate = (a: ReportHistoryEntry, b: ReportHistoryEntry) => b.createdAt.localeCompare(a.createdAt)
  if (q.sort === 'oldest') return list.sort((a, b) => -byDate(a, b))
  if (q.sort === 'category') return list.sort((a, b) => a.title.localeCompare(b.title) || byDate(a, b))
  return list.sort(byDate)
}
