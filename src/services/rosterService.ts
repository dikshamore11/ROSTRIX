/**
 * Employee roster days.
 *
 * A day combines availability (joining date, status, approved leave, weekly
 * offs, public holidays) with the SAVED monthly roster (`rosterPlanService`):
 * rostered shifts set the brand and shift, rostered weekly offs / holidays
 * take the day off. Months without a saved roster fall back to a derivation
 * from the employee profile so forecasts still work.
 */
import { brandIdsOf } from '@/lib/assignments'
import { WEEKDAY_BY_JS_DAY } from '@/lib/workforce'
import type { DayStatus, Employee, RosterDay } from '@/types/domain'
import { toIsoDate } from '@/utils/date'
import { findHoliday } from './catalogService'
import { findApprovedLeaveOn, leaveTypeName } from './leaveService'
import { rosterPlanService } from './rosterPlanService'

export const startOfToday = () => {
  const d = new Date()
  return new Date(d.getFullYear(), d.getMonth(), d.getDate())
}

/** Deterministic pseudo-random [0,1) from a string — for stable demo absences. */
function seeded(value: string): number {
  let h = 2166136261
  for (const ch of value) h = Math.imul(h ^ ch.charCodeAt(0), 16777619)
  return ((h >>> 0) % 10_000) / 10_000
}

export interface RosterDayOptions {
  /**
   * Treat public holidays as working days (holiday duty) — used for brands
   * that operate on holidays. Leave and weekly offs still apply.
   */
  holidayDuty?: boolean
}

export function getRosterDay(employee: Employee, date: Date, today = startOfToday(), options: RosterDayOptions = {}): RosterDay {
  const iso = toIsoDate(date)
  if (iso < employee.joiningDate) return { date: iso, status: 'not_joined' }
  if (employee.status === 'inactive') return { date: iso, status: 'inactive' }

  const entry = rosterPlanService.getEntry(employee.id, iso)
  const holiday = findHoliday(iso)
  // A rostered shift on a public holiday is holiday duty.
  if (holiday && !options.holidayDuty && entry?.kind !== 'shift') return { date: iso, status: 'holiday', label: holiday.name }

  const leave = findApprovedLeaveOn(employee.id, iso)
  if (leave) return { date: iso, status: 'leave', label: leaveTypeName(leave.typeId) }
  if (employee.status === 'on_leave' && date >= today) return { date: iso, status: 'leave', label: 'Extended leave' }

  if (employee.weeklyOff.includes(WEEKDAY_BY_JS_DAY[date.getDay()])) return { date: iso, status: 'weekly_off' }

  if (entry?.kind === 'weekly_off') return { date: iso, status: 'weekly_off', label: 'Rostered weekly off' }
  if (entry?.kind === 'holiday') return { date: iso, status: 'holiday', label: entry.note || 'Rostered holiday' }
  if (entry?.kind === 'shift') {
    if (date < today && seeded(`${employee.id}:${iso}`) < 0.035) return { date: iso, status: 'absent', shift: entry.shift ?? employee.shift, brandId: entry.brandId }
    return { date: iso, status: 'working', shift: entry.shift ?? employee.shift, brandId: entry.brandId }
  }

  // Saved month, nothing rostered: available but not yet allocated to a brand.
  const planned = Boolean(rosterPlanService.getMonth(iso.slice(0, 7)))
  const brandIds = planned ? [] : brandIdsOf(employee)
  const brandId = brandIds.length ? brandIds[date.getDate() % brandIds.length] : undefined
  if (date < today && seeded(`${employee.id}:${iso}`) < 0.035) {
    return { date: iso, status: 'absent', shift: employee.shift, brandId }
  }
  return { date: iso, status: 'working', shift: employee.shift, brandId }
}

/** Every day of a month (month is 0-based). */
export function getMonthRoster(employee: Employee, year: number, month: number): RosterDay[] {
  const today = startOfToday()
  const days = new Date(year, month + 1, 0).getDate()
  return Array.from({ length: days }, (_, i) => getRosterDay(employee, new Date(year, month, i + 1), today))
}

/** Availability today, or null if the employee isn't part of the active workforce. */
export function getTodayStatus(employee: Employee): DayStatus | null {
  const day = getRosterDay(employee, startOfToday())
  if (day.status === 'inactive' || day.status === 'not_joined') return null
  return day.status === 'absent' ? 'working' : day.status
}

export interface MonthSummary {
  scheduled: number
  worked: number
  absent: number
  leave: number
  weeklyOff: number
  holidays: number
  upcomingShifts: number
  /** Present ÷ elapsed scheduled days, in percent (null if nothing elapsed). */
  attendanceRate: number | null
  shiftsByBrand: Record<string, number>
}

export function summariseMonth(days: RosterDay[]): MonthSummary {
  const todayIso = toIsoDate(startOfToday())
  const s: MonthSummary = { scheduled: 0, worked: 0, absent: 0, leave: 0, weeklyOff: 0, holidays: 0, upcomingShifts: 0, attendanceRate: null, shiftsByBrand: {} }

  for (const d of days) {
    if (d.status === 'working' || d.status === 'absent') {
      s.scheduled++
      if (d.brandId) s.shiftsByBrand[d.brandId] = (s.shiftsByBrand[d.brandId] ?? 0) + 1
      if (d.date >= todayIso) s.upcomingShifts++
      else if (d.status === 'working') s.worked++
      else s.absent++
    } else if (d.status === 'leave') s.leave++
    else if (d.status === 'weekly_off') s.weeklyOff++
    else if (d.status === 'holiday') s.holidays++
  }
  const elapsed = s.worked + s.absent
  s.attendanceRate = elapsed ? Math.round((s.worked / elapsed) * 1000) / 10 : null
  return s
}

export interface RosterImpact {
  /** Scheduled shifts from today to the end of the current month. */
  upcomingShifts: number
  brandIds: string[]
  nextShift?: RosterDay
}

/** Active roster assignments that deleting/deactivating the employee would orphan. */
export function getRosterImpact(employee: Employee): RosterImpact {
  const today = startOfToday()
  const days = getMonthRoster(employee, today.getFullYear(), today.getMonth()).filter((d) => d.date >= toIsoDate(today))
  const shifts = days.filter((d) => d.status === 'working')
  return {
    upcomingShifts: shifts.length,
    brandIds: [...new Set(shifts.map((d) => d.brandId).filter((b): b is string => Boolean(b)))],
    nextShift: shifts[0],
  }
}

/** Next N days of roster starting today. */
export function getUpcomingRoster(employee: Employee, days = 7): RosterDay[] {
  const today = startOfToday()
  return Array.from({ length: days }, (_, i) => getRosterDay(employee, new Date(today.getFullYear(), today.getMonth(), today.getDate() + i), today))
}
