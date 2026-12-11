/** Leave-page view model: enriched rows, KPIs, filters and sorting. */
import { LEAVE_STATUSES } from '@/lib/leaves'
import type { ApprovalStatus, Employee, LeaveRequest, LeaveTypeConfig, Pod } from '@/types/domain'
import { getRosterDay, startOfToday } from '@/services/rosterService'
import { addDays, parseIsoDate, toIsoDate } from '@/utils/date'

export type LeavePhase = 'past' | 'ongoing' | 'upcoming'

export interface LeaveRow {
  leave: LeaveRequest
  employee: Employee | undefined
  pod: Pod | undefined
  type: LeaveTypeConfig | undefined
  phase: LeavePhase
}

export const todayIso = () => toIsoDate(new Date())
export const isoIn = (days: number) => toIsoDate(addDays(new Date(), days))

export function phaseOf(l: Pick<LeaveRequest, 'startDate' | 'endDate'>, today = todayIso()): LeavePhase {
  return l.endDate < today ? 'past' : l.startDate <= today ? 'ongoing' : 'upcoming'
}

export const PHASE_LABEL: Record<LeavePhase, string> = { past: 'Completed', ongoing: 'Ongoing', upcoming: 'Upcoming' }

export function buildLeaveRows(leaves: LeaveRequest[], employees: Employee[], pods: Pod[], types: LeaveTypeConfig[]): LeaveRow[] {
  const byEmp = new Map(employees.map((e) => [e.id, e]))
  const byPod = new Map(pods.map((p) => [p.id, p]))
  const byType = new Map(types.map((t) => [t.id, t]))
  const today = todayIso()
  return leaves.map((leave) => {
    const employee = byEmp.get(leave.employeeId)
    return { leave, employee, pod: employee ? byPod.get(employee.podId) : undefined, type: byType.get(leave.typeId), phase: phaseOf(leave, today) }
  })
}

/* ---------------------------------- KPIs ---------------------------------- */

export interface LeaveKpis {
  total: number
  thisMonth: number
  pending: number
  oldestPendingDays: number | null
  approved: number
  approvedDays: number
  rejected: number
  rejectionRate: number | null
  onLeaveNow: number
  returningThisWeek: number
  upcoming: number
  upcomingPending: number
}

export const UPCOMING_WINDOW_DAYS = 30

export function getLeaveKpis(leaves: LeaveRequest[]): LeaveKpis {
  const today = todayIso()
  const horizon = isoIn(UPCOMING_WINDOW_DAYS)
  const weekEnd = isoIn(7)
  const month = today.slice(0, 7)
  const by = (s: ApprovalStatus) => leaves.filter((l) => l.status === s)
  const pending = by('pending')
  const approved = by('approved')
  const rejected = by('rejected')
  const current = approved.filter((l) => l.startDate <= today && l.endDate >= today)
  const decided = approved.length + rejected.length
  const oldest = pending.reduce<number | null>((max, l) => {
    const d = Math.floor((Date.now() - new Date(l.requestedAt).getTime()) / 86_400_000)
    return max === null || d > max ? d : max
  }, null)
  return {
    total: leaves.length,
    thisMonth: leaves.filter((l) => l.requestedAt.slice(0, 7) === month).length,
    pending: pending.length,
    oldestPendingDays: oldest,
    approved: approved.length,
    approvedDays: approved.reduce((s, l) => s + l.days, 0),
    rejected: rejected.length,
    rejectionRate: decided ? Math.round((rejected.length / decided) * 100) : null,
    onLeaveNow: new Set(current.map((l) => l.employeeId)).size,
    returningThisWeek: new Set(current.filter((l) => l.endDate <= weekEnd).map((l) => l.employeeId)).size,
    upcoming: approved.filter((l) => l.startDate > today && l.startDate <= horizon).length,
    upcomingPending: pending.filter((l) => l.startDate > today && l.startDate <= horizon).length,
  }
}

/* ----------------------------- Filters & sort ----------------------------- */

export type LeavePeriod = '' | 'ongoing' | 'upcoming' | 'past' | 'this-month' | 'next-30'

export const LEAVE_PERIOD_OPTIONS: Array<{ value: Exclude<LeavePeriod, ''>; label: string }> = [
  { value: 'ongoing', label: 'On leave now' },
  { value: 'upcoming', label: 'Starting in 30 days' },
  { value: 'next-30', label: 'Next 30 days' },
  { value: 'this-month', label: 'This month' },
  { value: 'past', label: 'Completed' },
]

export interface LeaveFilters {
  q: string
  status: ApprovalStatus | ''
  type: string
  pod: string
  employee: string
  period: LeavePeriod
}

export const EMPTY_LEAVE_FILTERS: LeaveFilters = { q: '', status: '', type: '', pod: '', employee: '', period: '' }

export type LeaveSortField = 'id' | 'employee' | 'start' | 'end' | 'days' | 'requested' | 'status'
export type LeaveSortKey = `${LeaveSortField}-${'asc' | 'desc'}`
export const DEFAULT_LEAVE_SORT: LeaveSortKey = 'requested-desc'

export const LEAVE_SORT_OPTIONS: Array<{ value: LeaveSortKey; label: string }> = [
  { value: 'requested-desc', label: 'Newest requests first' },
  { value: 'requested-asc', label: 'Oldest requests first' },
  { value: 'start-asc', label: 'Start date · soonest' },
  { value: 'start-desc', label: 'Start date · latest' },
  { value: 'days-desc', label: 'Most working days' },
  { value: 'employee-asc', label: 'Employee A–Z' },
  { value: 'status-asc', label: 'Status (pending first)' },
  { value: 'id-desc', label: 'Request ID · newest' },
]

export const isSortKey = (v: string | null): v is LeaveSortKey => !!v && /^(id|employee|start|end|days|requested|status)-(asc|desc)$/.test(v)

export function filterLeaveRows(rows: LeaveRow[], f: LeaveFilters): LeaveRow[] {
  const q = f.q.trim().toLowerCase()
  const today = todayIso()
  const month = today.slice(0, 7)
  const next30 = isoIn(30)
  return rows.filter(({ leave: l, employee, pod, type }) => {
    if (f.status && l.status !== f.status) return false
    if (f.type && l.typeId !== f.type) return false
    if (f.pod && employee?.podId !== f.pod) return false
    if (f.employee && l.employeeId !== f.employee) return false
    if (f.period === 'ongoing' && !(l.startDate <= today && l.endDate >= today)) return false
    if (f.period === 'upcoming' && !(l.startDate > today && l.startDate <= next30)) return false
    if (f.period === 'past' && !(l.endDate < today)) return false
    if (f.period === 'this-month' && !(l.startDate.slice(0, 7) <= month && l.endDate.slice(0, 7) >= month)) return false
    if (f.period === 'next-30' && !(l.startDate <= next30 && l.endDate >= today)) return false
    if (!q) return true
    return [l.id, l.employeeId, employee?.name, pod?.name, pod?.code, type?.name, type?.code, l.reason, l.status].some((v) => v?.toLowerCase().includes(q))
  })
}

const STATUS_ORDER = Object.fromEntries(LEAVE_STATUSES.map((s, i) => [s, i])) as Record<ApprovalStatus, number>

export function sortLeaveRows(rows: LeaveRow[], key: LeaveSortKey): LeaveRow[] {
  const [field, dir] = key.split('-') as [LeaveSortField, 'asc' | 'desc']
  const sign = dir === 'asc' ? 1 : -1
  const value = (r: LeaveRow): string | number => {
    switch (field) {
      case 'id':
        return Number(r.leave.id.replace(/\D/g, '')) || 0
      case 'employee':
        return r.employee?.name.toLowerCase() ?? r.leave.employeeId
      case 'start':
        return r.leave.startDate
      case 'end':
        return r.leave.endDate
      case 'days':
        return r.leave.days
      case 'requested':
        return r.leave.requestedAt
      case 'status':
        return STATUS_ORDER[r.leave.status]
    }
  }
  return [...rows].sort((a, b) => {
    const va = value(a)
    const vb = value(b)
    const c = va < vb ? -1 : va > vb ? 1 : 0
    return c * sign || b.leave.requestedAt.localeCompare(a.leave.requestedAt)
  })
}

/** First day after `endIso` the employee is rostered to work (for "back on"). */
export function backOn(employee: Employee, endIso: string): string {
  const start = addDays(parseIsoDate(endIso), 1)
  for (let i = 0; i < 21; i++) {
    const d = addDays(start, i)
    const s = getRosterDay(employee, d, startOfToday()).status
    if (s === 'working' || s === 'absent') return toIsoDate(d)
  }
  return toIsoDate(start)
}
