/**
 * Leave requests (prototype, persisted to localStorage).
 *
 * Only APPROVED leave affects availability: `findApprovedLeaveOn` is the single
 * hook used by `rosterService.getRosterDay`, so coverage, pod metrics, the
 * dashboard and the future roster engine all see an approval immediately.
 * Pending and rejected requests never block scheduling.
 */
import { CURRENT_APPROVER, MAX_LEAVE_HORIZON_DAYS, MAX_LEAVE_SPAN_DAYS } from '@/lib/leaves'
import { WEEKDAY_BY_JS_DAY } from '@/lib/workforce'
import type { ApprovalStatus, Employee, LeaveRequest, LeaveRequestInput, LeaveTypeConfig } from '@/types/domain'
import { addDays, daysBetween, parseIsoDate, toIsoDate } from '@/utils/date'
import { findHoliday } from './catalogService'
import { LEAVE_SEED_ROWS, seedDate, seedRequestedAt } from './demo/leaveSeed'
import { employeeService } from './employeeService'
import { leaveTypeService } from './leaveTypeService'
import { createPersistentStore } from './persistentStore'

/* ------------------------------ Working days ------------------------------ */

export interface WorkingDayBreakdown {
  /** Working days the leave consumes. */
  days: number
  dates: string[]
  weeklyOffs: string[]
  holidays: { date: string; name: string }[]
}

/** Working days in [start, end] on the employee's calendar (weekly offs and public holidays excluded). */
export function countWorkingDays(employee: Pick<Employee, 'weeklyOff'>, startIso: string, endIso: string): WorkingDayBreakdown {
  const out: WorkingDayBreakdown = { days: 0, dates: [], weeklyOffs: [], holidays: [] }
  if (!startIso || !endIso || endIso < startIso) return out
  const end = parseIsoDate(endIso)
  for (let d = parseIsoDate(startIso); d <= end; d = addDays(d, 1)) {
    const iso = toIsoDate(d)
    if (employee.weeklyOff.includes(WEEKDAY_BY_JS_DAY[d.getDay()])) out.weeklyOffs.push(iso)
    else {
      const holiday = findHoliday(iso)
      if (holiday) out.holidays.push({ date: iso, name: holiday.name })
      else out.dates.push(iso)
    }
  }
  out.days = out.dates.length
  return out
}

/* --------------------------------- Store --------------------------------- */

function buildSeed(): LeaveRequest[] {
  const employees = new Map(employeeService.list().map((e) => [e.id, e]))
  return LEAVE_SEED_ROWS.filter((r) => employees.has(r.employeeId)).map((r) => {
    const startDate = seedDate(r.start)
    const endDate = seedDate(r.end)
    const requestedAt = seedRequestedAt(r.start, r.lead)
    const decided = r.status !== 'pending'
    const decidedAt = decided ? new Date(Math.min(Date.now() - 3_600_000, new Date(requestedAt).getTime() + 26 * 3_600_000)).toISOString() : undefined
    return {
      id: r.id,
      employeeId: r.employeeId,
      typeId: r.typeId,
      startDate,
      endDate,
      days: Math.max(1, countWorkingDays(employees.get(r.employeeId)!, startDate, endDate).days),
      reason: r.reason,
      notes: r.notes,
      status: r.status,
      requestedAt,
      decidedAt,
      decidedBy: decided ? (r.decidedBy ?? CURRENT_APPROVER) : undefined,
      decisionComment: r.comment,
    }
  })
}

const isLeaveList = (value: unknown): value is LeaveRequest[] =>
  Array.isArray(value) &&
  value.every(
    (l) =>
      l && typeof l === 'object' && typeof l.id === 'string' && typeof l.typeId === 'string' && typeof l.startDate === 'string' && typeof l.status === 'string',
  )

const store = createPersistentStore<LeaveRequest[]>('rostrix:leaves:v1', buildSeed, isLeaveList)

/* ------------------------------- Validation ------------------------------- */

export class LeaveValidationError extends Error {
  readonly field: keyof LeaveRequestInput | 'form'

  constructor(field: keyof LeaveRequestInput | 'form', message: string) {
    super(message)
    this.name = 'LeaveValidationError'
    this.field = field
  }
}

const todayIso = () => toIsoDate(new Date())
const overlaps = (a: { startDate: string; endDate: string }, b: { startDate: string; endDate: string }) => a.startDate <= b.endDate && b.startDate <= a.endDate
const blocking = (l: LeaveRequest) => l.status === 'pending' || l.status === 'approved'

/** Working days of this employee's pending + approved requests of a type in a calendar year. */
function usedInYear(employeeId: string, typeId: string, year: number, excludeId?: string): number {
  return store
    .get()
    .filter((l) => l.id !== excludeId && l.employeeId === employeeId && l.typeId === typeId && blocking(l) && l.startDate.startsWith(String(year)))
    .reduce((sum, l) => sum + l.days, 0)
}

export interface LeaveCheck {
  employee: Employee
  type: LeaveTypeConfig
  breakdown: WorkingDayBreakdown
  /** Allowance left for the start date's year after this request (null = unlimited). */
  remaining: number | null
}

/**
 * Validates a request. Throws `LeaveValidationError` on the first problem.
 * `excludeId` is the request being edited (ignored for overlap / allowance).
 */
function check(raw: LeaveRequestInput, excludeId?: string): LeaveCheck {
  const input = { ...raw, reason: raw.reason.trim(), notes: raw.notes?.trim() }
  const employee = employeeService.getById(input.employeeId)
  if (!employee) throw new LeaveValidationError('employeeId', 'Select an employee.')
  if (employee.status === 'inactive') throw new LeaveValidationError('employeeId', `${employee.name} is inactive and cannot take leave.`)
  const type = leaveTypeService.getById(input.typeId)
  if (!type) throw new LeaveValidationError('typeId', 'Select a leave type.')
  const original = excludeId ? store.get().find((l) => l.id === excludeId) : undefined
  if (!type.active && original?.typeId !== type.id) throw new LeaveValidationError('typeId', `${type.name} is no longer offered.`)
  if (!input.startDate) throw new LeaveValidationError('startDate', 'Choose a start date.')
  if (!input.endDate) throw new LeaveValidationError('endDate', 'Choose an end date.')
  if (input.endDate < input.startDate) throw new LeaveValidationError('endDate', 'End date cannot be before the start date.')
  if (input.startDate < employee.joiningDate) throw new LeaveValidationError('startDate', `Starts before ${employee.name} joined.`)

  const earliest = toIsoDate(addDays(new Date(), -type.backdateDays))
  if (input.startDate < earliest)
    throw new LeaveValidationError(
      'startDate',
      type.backdateDays === 0
        ? `${type.name} cannot start in the past.`
        : `${type.name} can be back-dated by at most ${type.backdateDays} day${type.backdateDays === 1 ? '' : 's'}.`,
    )
  if (input.endDate > toIsoDate(addDays(new Date(), MAX_LEAVE_HORIZON_DAYS)))
    throw new LeaveValidationError('endDate', 'Requests can be made up to one year ahead.')
  if (daysBetween(input.startDate, input.endDate) > MAX_LEAVE_SPAN_DAYS)
    throw new LeaveValidationError('endDate', `A single request can span at most ${MAX_LEAVE_SPAN_DAYS} calendar days.`)

  if (input.reason.length < 5) throw new LeaveValidationError('reason', 'Give a short reason (at least 5 characters).')
  if (input.reason.length > 240) throw new LeaveValidationError('reason', 'Keep the reason under 240 characters.')
  if ((input.notes?.length ?? 0) > 500) throw new LeaveValidationError('notes', 'Keep notes under 500 characters.')

  const mine = store.get().filter((l) => l.employeeId === employee.id && l.id !== excludeId)
  const duplicate = mine.find((l) => blocking(l) && l.typeId === input.typeId && l.startDate === input.startDate && l.endDate === input.endDate)
  if (duplicate) throw new LeaveValidationError('form', `Duplicate request — ${duplicate.id} already covers these exact dates (${duplicate.status}).`)
  const clash = mine.find((l) => blocking(l) && overlaps(l, input))
  if (clash) throw new LeaveValidationError('startDate', `Overlaps ${clash.id} (${clash.status}, ${clash.startDate} → ${clash.endDate}).`)

  const breakdown = countWorkingDays(employee, input.startDate, input.endDate)
  if (breakdown.days === 0) throw new LeaveValidationError('endDate', 'These dates are all weekly offs or public holidays — no leave needed.')
  if (type.maxDaysPerRequest != null && breakdown.days > type.maxDaysPerRequest)
    throw new LeaveValidationError(
      'endDate',
      `${type.name} allows at most ${type.maxDaysPerRequest} working day${type.maxDaysPerRequest === 1 ? '' : 's'} per request.`,
    )

  let remaining: number | null = null
  if (type.annualAllowance != null) {
    const year = Number(input.startDate.slice(0, 4))
    remaining = type.annualAllowance - usedInYear(employee.id, type.id, year, excludeId) - breakdown.days
    if (remaining < 0)
      throw new LeaveValidationError(
        'endDate',
        `Exceeds the ${type.annualAllowance}-day ${year} ${type.name.toLowerCase()} allowance by ${-remaining} day${remaining === -1 ? '' : 's'}.`,
      )
  }
  return { employee, type, breakdown, remaining }
}

/* --------------------------------- Service -------------------------------- */

function nextId(): string {
  const max = store.get().reduce((m, l) => Math.max(m, Number(l.id.replace(/\D/g, '')) || 0), 2000)
  return `LV-${max + 1}`
}

export const leaveService = {
  list: (): LeaveRequest[] => store.get(),
  getById: (id: string): LeaveRequest | undefined => store.get().find((l) => l.id === id),
  subscribe: store.subscribe,

  /** Validation without writing — used for live form feedback. */
  check,
  /** Allowance used (pending + approved working days) for a type in a year. */
  usedInYear: (employeeId: string, typeId: string, year: number, excludeId?: string) => usedInYear(employeeId, typeId, year, excludeId),
  /** Number of requests referencing a leave type. */
  countByType: (typeId: string) => store.get().filter((l) => l.typeId === typeId).length,

  apply(input: LeaveRequestInput): LeaveRequest {
    const { breakdown } = check(input)
    const request: LeaveRequest = {
      id: nextId(),
      employeeId: input.employeeId,
      typeId: input.typeId,
      startDate: input.startDate,
      endDate: input.endDate,
      days: breakdown.days,
      reason: input.reason.trim(),
      notes: input.notes?.trim() || undefined,
      status: 'pending',
      requestedAt: new Date().toISOString(),
    }
    store.set([request, ...store.get()])
    return request
  },

  /** Edits a pending request (decided requests are immutable). */
  update(id: string, input: LeaveRequestInput): LeaveRequest {
    const current = store.get().find((l) => l.id === id)
    if (!current) throw new LeaveValidationError('form', 'Request not found.')
    if (current.status !== 'pending') throw new LeaveValidationError('form', 'Only pending requests can be edited.')
    if (input.employeeId !== current.employeeId) throw new LeaveValidationError('employeeId', 'The employee of a request cannot be changed.')
    const { breakdown } = check(input, id)
    const next: LeaveRequest = { ...current, ...input, reason: input.reason.trim(), notes: input.notes?.trim() || undefined, days: breakdown.days }
    store.set(store.get().map((l) => (l.id === id ? next : l)))
    return next
  },

  /** Approves or rejects a pending request. Rejection requires a comment. */
  decide(id: string, status: Exclude<ApprovalStatus, 'pending'>, comment = ''): LeaveRequest {
    const current = store.get().find((l) => l.id === id)
    if (!current) throw new Error('Request not found.')
    if (current.status !== 'pending') throw new Error(`${id} was already ${current.status}.`)
    const text = comment.trim()
    if (status === 'rejected' && text.length < 3) throw new LeaveValidationError('form', 'Add a comment explaining the rejection.')
    if (text.length > 300) throw new LeaveValidationError('form', 'Keep the comment under 300 characters.')
    if (status === 'approved') {
      const employee = employeeService.getById(current.employeeId)
      if (!employee || employee.status === 'inactive') throw new Error('The employee is inactive — reject this request instead.')
      const clash = store.get().find((l) => l.id !== id && l.employeeId === current.employeeId && l.status === 'approved' && overlaps(l, current))
      if (clash) throw new Error(`Cannot approve — overlaps approved ${clash.id}.`)
    }
    const next: LeaveRequest = { ...current, status, decidedAt: new Date().toISOString(), decidedBy: CURRENT_APPROVER, decisionComment: text || undefined }
    store.set(store.get().map((l) => (l.id === id ? next : l)))
    return next
  },

  remove(id: string) {
    store.set(store.get().filter((l) => l.id !== id))
  },

  /** Cleans up when an employee is deleted. */
  removeForEmployee(employeeId: string) {
    const next = store.get().filter((l) => l.employeeId !== employeeId)
    if (next.length !== store.get().length) store.set(next)
  },

  /** Approved leave overlapping [from, to] — the roster engine's input. */
  getApprovedLeaves(fromIso: string, toIso: string): LeaveRequest[] {
    return store.get().filter((l) => l.status === 'approved' && l.startDate <= toIso && l.endDate >= fromIso)
  },

  reset: () => store.reset(),
}

/* ------------------------- Existing read helpers ------------------------- */

/** Pending + approved requests ending today or later, soonest first (dashboard). */
export const getUpcomingLeaveRequests = (): LeaveRequest[] =>
  store
    .get()
    .filter((l) => l.endDate >= todayIso() && l.status !== 'rejected')
    .sort((a, b) => a.startDate.localeCompare(b.startDate))

/** Every leave for an employee, most recent first. */
export function getLeavesForEmployee(employeeId: string): LeaveRequest[] {
  return store
    .get()
    .filter((l) => l.employeeId === employeeId)
    .sort((a, b) => b.startDate.localeCompare(a.startDate))
}

/** Approved leave covering an ISO date, if any. Only approved leave affects availability. */
export function findApprovedLeaveOn(employeeId: string, isoDate: string): LeaveRequest | undefined {
  return approvedIndex().get(employeeId)?.find((l) => l.startDate <= isoDate && l.endDate >= isoDate)
}

/* Approved leave per employee — rebuilt only when the store snapshot changes (availability is queried per employee-day). */
let indexedSnapshot: LeaveRequest[] | null = null
let approvedByEmployee = new Map<string, LeaveRequest[]>()
function approvedIndex() {
  const list = store.get()
  if (list !== indexedSnapshot) {
    approvedByEmployee = new Map()
    for (const l of list) {
      if (l.status !== 'approved') continue
      const bucket = approvedByEmployee.get(l.employeeId)
      if (bucket) bucket.push(l)
      else approvedByEmployee.set(l.employeeId, [l])
    }
    indexedSnapshot = list
  }
  return approvedByEmployee
}

/** Display name of a leave type id (falls back to the id). */
export const leaveTypeName = (typeId: string) => leaveTypeService.getById(typeId)?.name ?? typeId
