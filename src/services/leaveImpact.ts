/**
 * Staffing impact of leave on brand-process coverage.
 * Built on `getBrandCoverage`, so operating calendars, holiday policies,
 * weekly offs and already-approved leave are all respected.
 */
import { processesFor } from '@/lib/assignments'
import { COVERAGE_WINDOW_DAYS } from '@/lib/brands'
import type { Brand, Employee, LeaveRequest } from '@/types/domain'
import { addDays, daysBetween, parseIsoDate, toIsoDate } from '@/utils/date'
import { getBrandCoverage, type BrandCoverage } from './coverageService'
import { getRosterDay, startOfToday } from './rosterService'

export interface ProcessImpactDay {
  date: string
  required: number
  /** Staff available with this leave in effect. */
  available: number
  /** True when this leave is what pushes the day below the minimum. */
  causedByLeave: boolean
}

export interface LeaveProcessImpact {
  brand: Brand
  processId: string
  minStaff: number
  operatingDays: number
  /** Operating days below the minimum with this leave in effect. */
  shortDays: ProcessImpactDay[]
  /** Short days caused by this leave alone. */
  causedDays: number
}

const MAX_IMPACT_DAYS = 62

/**
 * Brand-process coverage across the remaining days of a leave.
 * For a pending request the leave is simulated as approved; for an approved
 * one the current (already reduced) coverage is reported.
 */
export function getLeaveImpact(
  leave: Pick<LeaveRequest, 'employeeId' | 'startDate' | 'endDate' | 'status'>,
  employees: Employee[],
  brands: Brand[],
): LeaveProcessImpact[] {
  const employee = employees.find((e) => e.id === leave.employeeId)
  if (!employee || leave.status === 'rejected') return []
  const today = toIsoDate(startOfToday())
  const from = leave.startDate > today ? leave.startDate : today
  if (from > leave.endDate) return []
  const days = Math.min(MAX_IMPACT_DAYS, daysBetween(from, leave.endDate))
  const simulate = leave.status === 'pending'

  const out: LeaveProcessImpact[] = []
  for (const a of employee.assignments) {
    const brand = brands.find((b) => b.id === a.brandId)
    if (!brand || brand.status === 'paused') continue
    const coverage = getBrandCoverage(brand, employees, days, parseIsoDate(from))
    for (const processId of processesFor(employee, brand.id)) {
      const index = brand.processes.findIndex((r) => r.processId === processId)
      if (index < 0) continue
      const perDay = coverage.days.map((d) => ({ date: d.date, p: d.processes[index] })).filter(({ p }) => p.operating)
      const shortDays: ProcessImpactDay[] = []
      for (const { date, p } of perDay) {
        const counted = p.availableIds.includes(employee.id)
        const available = simulate && counted ? p.available - 1 : p.available
        if (available < p.required)
          shortDays.push({ date, required: p.required, available, causedByLeave: simulate ? counted && p.available >= p.required : false })
      }
      out.push({
        brand,
        processId,
        minStaff: brand.processes[index].minStaff,
        operatingDays: perDay.length,
        shortDays,
        causedDays: shortDays.filter((d) => d.causedByLeave).length,
      })
    }
  }
  return out
}

export interface LeaveGap {
  brand: Brand
  processId: string
  required: number
  /** Operating days in the window short of staff while someone assigned is on leave. */
  dates: string[]
  worstShortfall: number
  onLeave: Employee[]
}

/** Coverage gaps in the next `days` days that coincide with assigned staff on approved leave. */
export function getLeaveCoverageGaps(brands: Brand[], employees: Employee[], coverageMap: Map<string, BrandCoverage>, days = COVERAGE_WINDOW_DAYS): LeaveGap[] {
  const from = startOfToday()
  const leaveCache = new Map<string, boolean>()
  const onLeave = (e: Employee, iso: string, offset: number) => {
    const key = `${e.id}|${iso}`
    let v = leaveCache.get(key)
    if (v === undefined) {
      v = getRosterDay(e, addDays(from, offset), from, { holidayDuty: true }).status === 'leave'
      leaveCache.set(key, v)
    }
    return v
  }

  const gaps: LeaveGap[] = []
  for (const brand of brands) {
    const coverage = coverageMap.get(brand.id)
    if (!coverage?.tracked) continue
    brand.processes.forEach((rule, index) => {
      const assigned = employees.filter((e) => e.status !== 'inactive' && processesFor(e, brand.id).includes(rule.processId))
      const gap: LeaveGap = { brand, processId: rule.processId, required: rule.minStaff, dates: [], worstShortfall: 0, onLeave: [] }
      const people = new Set<Employee>()
      coverage.days.slice(0, days).forEach((day, offset) => {
        const p = day.processes[index]
        if (!p?.operating || p.available >= p.required) return
        const away = assigned.filter((e) => onLeave(e, day.date, offset))
        if (away.length === 0) return
        gap.dates.push(day.date)
        gap.worstShortfall = Math.max(gap.worstShortfall, p.required - p.available)
        away.forEach((e) => people.add(e))
      })
      if (gap.dates.length) gaps.push({ ...gap, onLeave: [...people] })
    })
  }
  return gaps.sort((a, b) => b.dates.length - a.dates.length || b.worstShortfall - a.worstShortfall)
}
