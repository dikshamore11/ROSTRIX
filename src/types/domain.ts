/* Core domain models for ROSTRIX. Shapes mirror the planned Supabase tables. */

export type PodStatus = 'active' | 'inactive'

/**
 * An operational team. Membership lives on `Employee.podId` (one primary pod
 * per employee) and brand allocation on `Brand.podId`; the pod itself only
 * stores its own attributes, its lead and the processes it supports.
 */
export interface Pod {
  /** Internal identifier referenced by employees and brands. Never changes. */
  id: string
  /** Unique business ID shown to users, e.g. POD-AUR. */
  code: string
  name: string
  description: string
  /** Employee ID of the pod lead (null until one is assigned). */
  leadId: string | null
  color: string
  status: PodStatus
  /** Supported processes. Processes run by the pod's brands are always included. */
  processIds: string[]
  createdAt: string
  updatedAt: string
}

export type PodInput = Omit<Pod, 'id' | 'createdAt' | 'updatedAt'>

export type PodActivityType = 'created' | 'updated' | 'status' | 'lead' | 'member_in' | 'member_out' | 'brand_in' | 'brand_out'

/** Audit trail entry for a pod. */
export interface PodActivity {
  id: string
  podId: string
  type: PodActivityType
  title: string
  detail?: string
  at: string
}

export type ProcessCategory = 'customer_care' | 'sales' | 'retention' | 'logistics' | 'operations' | 'other'
/** Inactive processes keep their links and assignments but carry no staffing requirement. */
export type ProcessStatus = 'active' | 'inactive'
export type ProcessPriority = 'critical' | 'high' | 'medium' | 'low'

/**
 * A unit of work brands outsource, e.g. Customer Support or NDR.
 * Operating rules are NOT stored here: each brand keeps its own rule per
 * process (`Brand.processes`), so one process can run differently per brand.
 */
export interface Process {
  id: string
  name: string
  /** Unique short code shown in badges, e.g. "CS", "NDR". */
  shortName: string
  description: string
  /** True for processes created by managers (vs the four standard ones). */
  custom: boolean
  color: string
  category: ProcessCategory
  status: ProcessStatus
  priority: ProcessPriority
  /** Default minimum staff per operating day when the process is added to a brand. */
  defaultMinStaff: number
  createdAt: string
  updatedAt: string
}

export type ProcessInput = Omit<Process, 'id' | 'custom' | 'createdAt' | 'updatedAt'>

/* --------------------------------- Brands --------------------------------- */

export type BrandStatus = 'active' | 'onboarding' | 'paused'
/** Whether operations continue on public holidays. */
export type HolidayPolicy = 'open' | 'closed'

export interface OperatingSchedule {
  /** Weekdays the brand (or process) operates. */
  days: Weekday[]
  holidayPolicy: HolidayPolicy
}

/** A process run for a brand, with its staffing requirement. */
export interface BrandProcessRule {
  processId: string
  /** Minimum employees on duty for this process on every operating day. */
  minStaff: number
  /** Process-specific calendar; `null` inherits the brand's schedule. */
  schedule: OperatingSchedule | null
}

export interface Brand {
  /** Business identifier, e.g. BR-101. Unique and immutable. */
  id: string
  name: string
  description: string
  industry: string
  status: BrandStatus
  podId: string
  color: string
  schedule: OperatingSchedule
  /** Minimum distinct employees on duty across all processes per operating day. */
  minDailyCoverage: number
  processes: BrandProcessRule[]
  createdAt: string
  updatedAt: string
}

export type BrandInput = Omit<Brand, 'createdAt' | 'updatedAt'>

/* -------------------------------- Employees ------------------------------- */

export type Weekday = 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun'
export type ShiftId = 'morning' | 'general' | 'evening' | 'night'
export type EmploymentStatus = 'active' | 'on_leave' | 'inactive'
export type Designation =
  | 'Pod Lead'
  | 'Senior Associate'
  | 'Associate'
  | 'Quality Analyst'
  | 'Subject Matter Expert'
  | 'Trainee'

export interface Employee {
  /** Business identifier, e.g. EMP-1001. Unique. */
  id: string
  name: string
  email: string
  phone: string
  designation: Designation
  podId: string
  /** Employee ID of the pod lead this person reports to (null for pod leads). */
  podLeadId: string | null
  /** ISO date (yyyy-mm-dd). */
  joiningDate: string
  status: EmploymentStatus
  /** Processes the employee is trained on. First entry is the primary skill. */
  processIds: string[]
  /** Brand → processes this employee handles. Source of truth for brand staffing. */
  assignments: BrandAssignment[]
  weeklyOff: Weekday[]
  shift: ShiftId
  location: string
  createdAt: string
  updatedAt: string
}

export interface BrandAssignment {
  brandId: string
  /** Non-empty; each must be a process the brand runs. */
  processIds: string[]
}

/** Editable fields — what the add/edit form produces. */
export type EmployeeInput = Omit<Employee, 'createdAt' | 'updatedAt'>

/* --------------------------------- Roster --------------------------------- */

/** Day-level availability, derived from weekly offs, leaves and holidays. */
export type DayStatus = 'working' | 'weekly_off' | 'leave' | 'holiday'

/** A day in an employee's monthly roster. `absent` only occurs on past days. */
export type RosterDayStatus = DayStatus | 'absent' | 'inactive' | 'not_joined'

export interface RosterDay {
  date: string
  status: RosterDayStatus
  shift?: ShiftId
  brandId?: string
  label?: string
}

/* ------------------------------ Roster plans ------------------------------ */

/**
 * What a manager (or, later, the roster generator) planned for one employee
 * on one day. Absence of an entry means "nothing planned" — the day is
 * either unavailable (leave, weekly off, holiday…) or an unassigned shift.
 *   • shift      — works for `brandId` / `processId` in `shift`
 *   • weekly_off — extra weekly off granted on a normally working day
 *   • holiday    — day off marked as a holiday for this employee (e.g. comp-off)
 */
export type RosterEntryKind = 'shift' | 'weekly_off' | 'holiday'

/** Who produced an entry — lets the generator only replace its own work. */
export type RosterEntrySource = 'manual' | 'copied' | 'seed' | 'generated'

export interface RosterEntry {
  employeeId: string
  /** ISO date (yyyy-mm-dd). One entry per employee per date. */
  date: string
  kind: RosterEntryKind
  brandId?: string
  processId?: string
  shift?: ShiftId
  note?: string
  source: RosterEntrySource
  /** ISO timestamp of the last change. */
  updatedAt: string
}

/** A saved monthly roster. */
export interface RosterMonth {
  /** yyyy-mm */
  month: string
  entries: RosterEntry[]
  /** ISO timestamp of the last save. */
  savedAt: string
  savedBy: string
  /** Incremented on each save. */
  revision: number
}

/* --------------------------------- Leaves --------------------------------- */

export type ApprovalStatus = 'pending' | 'approved' | 'rejected'

/** Administrator-configurable leave category (Casual, Sick, …). */
export interface LeaveTypeConfig {
  id: string
  name: string
  /** Short unique code, e.g. CL. */
  code: string
  description: string
  color: string
  paid: boolean
  /** How many days in the past a request may start (0 = today or later only). */
  backdateDays: number
  /** Maximum working days in one request (null = no limit). */
  maxDaysPerRequest: number | null
  /** Working days allowed per calendar year (null = no limit). */
  annualAllowance: number | null
  active: boolean
  createdAt: string
  updatedAt: string
}

export type LeaveTypeInput = Omit<LeaveTypeConfig, 'id' | 'createdAt' | 'updatedAt'>

/**
 * A leave request. Only `approved` requests affect availability (rosters,
 * coverage, pod availability); pending and rejected ones never block scheduling.
 */
export interface LeaveRequest {
  id: string
  employeeId: string
  typeId: string
  /** ISO date (yyyy-mm-dd). */
  startDate: string
  endDate: string
  /** Working days on the employee's calendar (excludes weekly offs and public holidays). */
  days: number
  reason: string
  notes?: string
  status: ApprovalStatus
  /** ISO timestamp the request was raised. */
  requestedAt: string
  decidedAt?: string
  decidedBy?: string
  decisionComment?: string
}

export type LeaveRequestInput = Pick<LeaveRequest, 'employeeId' | 'typeId' | 'startDate' | 'endDate' | 'reason'> & { notes?: string }

/* ------------------------------ Operations -------------------------------- */

export type Severity = 'critical' | 'high' | 'medium' | 'low'
export type AlertCategory = 'coverage' | 'leave' | 'conflict' | 'holiday'

export interface OperationalAlert {
  id: string
  category: AlertCategory
  severity: Severity
  title: string
  summary: string
  details: Array<{ label: string; value: string }>
  recommendation: string
  actionLabel: string
  actionPath: string
}

export interface SchedulingConflict {
  id: string
  employeeId: string
  description: string
}

export type ActivityType = 'roster' | 'leave' | 'assignment' | 'operations'

export interface ActivityItem {
  id: string
  type: ActivityType
  actor: string
  action: string
  target: string
  /** ISO timestamp. */
  timestamp: string
}

export type NotificationTone = 'info' | 'success' | 'warning' | 'danger'

export interface AppNotification {
  id: string
  title: string
  description: string
  tone: NotificationTone
  timestamp: string
  read: boolean
  path?: string
}

export interface PublicHoliday {
  name: string
  /** ISO date (yyyy-mm-dd). */
  date: string
  region: string
}
