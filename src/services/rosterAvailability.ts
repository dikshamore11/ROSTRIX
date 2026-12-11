/**
 * Base availability for scheduling — what is true about an employee on a day
 * BEFORE any roster entry is applied:
 *   joining date → employment status → APPROVED leave → weekly-off preference → public holiday.
 *
 * Pending and rejected leave never appear here, so they never block scheduling.
 * This layer deliberately ignores roster entries (validation and coverage
 * combine both), which keeps it reusable by the future roster generator.
 */
import { WEEKDAY_BY_JS_DAY } from '@/lib/workforce'
import type { Employee } from '@/types/domain'
import { parseIsoDate, toIsoDate } from '@/utils/date'
import { findHoliday } from './catalogService'
import { findApprovedLeaveOn, leaveTypeName } from './leaveService'

export type AvailabilityStatus = 'available' | 'weekly_off' | 'leave' | 'holiday' | 'inactive' | 'not_joined'

export interface Availability {
  status: AvailabilityStatus
  /** Human label: leave type, holiday name, … */
  label?: string
  leaveId?: string
  leaveTypeId?: string
  /** Public holiday name (also set when the status is something else, e.g. weekly off). */
  holiday?: string
}

export const AVAILABILITY_LABEL: Record<AvailabilityStatus, string> = {
  available: 'Available',
  weekly_off: 'Weekly off',
  leave: 'Approved leave',
  holiday: 'Public holiday',
  inactive: 'Inactive employee',
  not_joined: 'Not joined yet',
}

const todayIso = () => toIsoDate(new Date())

export function getAvailability(employee: Employee, iso: string, today = todayIso()): Availability {
  const holiday = findHoliday(iso)?.name
  if (iso < employee.joiningDate) return { status: 'not_joined', label: `Joins ${employee.joiningDate}`, holiday }
  if (employee.status === 'inactive') return { status: 'inactive', holiday }

  const leave = findApprovedLeaveOn(employee.id, iso)
  if (leave) return { status: 'leave', label: leaveTypeName(leave.typeId), leaveId: leave.id, leaveTypeId: leave.typeId, holiday }
  if (employee.status === 'on_leave' && iso >= today) return { status: 'leave', label: 'Extended leave', holiday }

  if (employee.weeklyOff.includes(WEEKDAY_BY_JS_DAY[parseIsoDate(iso).getDay()])) return { status: 'weekly_off', holiday }
  if (holiday) return { status: 'holiday', label: holiday, holiday }
  return { status: 'available' }
}

/**
 * Can the employee be given a shift at all on this day?
 * Public holidays are schedulable only for processes that operate on holidays
 * (checked by validation against the brand calendar).
 */
export const isSchedulable = (a: Availability) => a.status === 'available' || a.status === 'holiday'
