/**
 * DEMO DATA — static sample records used until the Supabase backend is wired.
 * Nothing outside `src/services` should import from this file directly;
 * consume it through the service layer (e.g. dashboardService).
 *
 * Dates are generated relative to "now" so the demo always looks current.
 */
import type {
  ActivityItem,
  AppNotification,
  OperationalAlert,
  PublicHoliday,
  SchedulingConflict,
} from '@/types/domain'
import { nextAnnualDate, toIsoDate } from '@/utils/date'

const now = Date.now()
const minutesAgo = (m: number) => new Date(now - m * 60_000).toISOString()



/** National holidays observed across all locations (annual, fixed-date). */
const ANNUAL_HOLIDAYS: Array<{ name: string; month: number; day: number }> = [
  { name: 'Republic Day', month: 0, day: 26 },
  { name: 'Independence Day', month: 7, day: 15 },
  { name: 'Gandhi Jayanti', month: 9, day: 2 },
  { name: 'Christmas Day', month: 11, day: 25 },
]

const thisYear = new Date().getFullYear()
export const PUBLIC_HOLIDAYS: PublicHoliday[] = [thisYear - 1, thisYear, thisYear + 1].flatMap((year) =>
  ANNUAL_HOLIDAYS.map((h) => ({ name: h.name, date: toIsoDate(new Date(year, h.month, h.day)), region: 'All locations' })),
)

export const SCHEDULING_CONFLICTS: SchedulingConflict[] = [
  { id: 'CF-301', employeeId: 'EMP-1013', description: 'Assigned to Evening shift less than 11h after a Night shift.' },
  { id: 'CF-302', employeeId: 'EMP-1023', description: 'Double-booked on Tailtide Pet Co. and Crumbwell Snacks.' },
  { id: 'CF-303', employeeId: 'EMP-1030', description: 'Scheduled for 7 consecutive working days.' },
]

const holiday = nextAnnualDate(11, 25)
export const UPCOMING_HOLIDAY: PublicHoliday = {
  name: 'Christmas Day',
  date: toIsoDate(holiday),
  region: 'All locations',
}

export const ALERTS: OperationalAlert[] = [
  {
    id: 'AL-2',
    category: 'leave',
    severity: 'high',
    title: '5 leave requests awaiting approval',
    summary: 'Two requests start within the next 72 hours.',
    details: [
      { label: 'Pending requests', value: '5' },
      { label: 'Earliest start', value: 'In 2 days' },
      { label: 'Most affected pod', value: 'Zenith' },
      { label: 'SLA', value: 'Respond within 24h' },
    ],
    recommendation: 'Review Zenith pod requests first — approving all three will drop Tailtide Pet Co. NDR cover below its minimum.',
    actionLabel: 'Review leaves',
    actionPath: '/leaves',
  },
  {
    id: 'AL-3',
    category: 'conflict',
    severity: 'medium',
    title: '3 scheduling conflicts detected',
    summary: 'Rest-period and double-booking violations in next week’s roster.',
    details: [
      { label: 'Rest-period violations', value: '1' },
      { label: 'Double bookings', value: '1' },
      { label: 'Consecutive-day breaches', value: '1' },
      { label: 'Affected pods', value: 'Nova, Zenith, Vertex' },
    ],
    recommendation: 'Resolve conflicts before publishing the roster to avoid compliance issues.',
    actionLabel: 'Resolve in roster',
    actionPath: '/roster',
  },
  {
    id: 'AL-4',
    category: 'holiday',
    severity: 'low',
    title: `Upcoming public holiday · ${UPCOMING_HOLIDAY.name}`,
    summary: 'Plan reduced staffing and holiday-pay rotation in advance.',
    details: [
      { label: 'Holiday', value: UPCOMING_HOLIDAY.name },
      { label: 'Date', value: holiday.toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) },
      { label: 'Applies to', value: UPCOMING_HOLIDAY.region },
      { label: '24×7 brands needing cover', value: '4' },
    ],
    recommendation: 'Publish the holiday rotation at least 7 days in advance.',
    actionLabel: 'Plan holiday roster',
    actionPath: '/roster',
  },
]

export const ACTIVITY: ActivityItem[] = [
  { id: 'ac-1', type: 'leave', actor: 'Priya Sharma', action: 'approved sick leave for', target: 'Rohan Das', timestamp: minutesAgo(12) },
  { id: 'ac-2', type: 'roster', actor: 'System', action: 'flagged a rest-period conflict for', target: 'Pooja Pillai', timestamp: minutesAgo(38) },
  { id: 'ac-3', type: 'assignment', actor: 'Ananya Iyer', action: 'assigned Simran Kaur to', target: 'Tailtide Pet Co. · ACC', timestamp: minutesAgo(75) },
  { id: 'ac-4', type: 'roster', actor: 'Operations Manager', action: 'published week 2 roster for', target: 'Pod Zenith', timestamp: minutesAgo(140) },
  { id: 'ac-5', type: 'operations', actor: 'Karan Mehta', action: 'raised coverage target to 95% for', target: 'Voltrix Audio', timestamp: minutesAgo(220) },
  { id: 'ac-6', type: 'leave', actor: 'Karan Mehta', action: 'rejected leave request from', target: 'Farhan Qureshi', timestamp: minutesAgo(310) },
  { id: 'ac-7', type: 'assignment', actor: 'Operations Manager', action: 'moved Divya Krishnan to', target: 'Tailtide Pet Co. · NDR', timestamp: minutesAgo(26 * 60) },
  { id: 'ac-8', type: 'operations', actor: 'System', action: 'onboarded new brand', target: 'Mirelle Haircare', timestamp: minutesAgo(29 * 60) },
]

export const NOTIFICATIONS: AppNotification[] = [
  { id: 'nt-1', title: 'Coverage gap detected', description: 'StrideLoop has a single CS agent — weekly offs leave days uncovered.', tone: 'danger', timestamp: minutesAgo(8), read: false, path: '/brands/BR-110?tab=coverage' },
  { id: 'nt-2', title: 'New leave request', description: 'Harsh Agarwal requested 5 days of earned leave.', tone: 'warning', timestamp: minutesAgo(42), read: false, path: '/leaves' },
  { id: 'nt-3', title: 'Roster published', description: 'Week 2 roster for Pod Zenith is live.', tone: 'success', timestamp: minutesAgo(140), read: false, path: '/roster' },
  { id: 'nt-4', title: 'Holiday reminder', description: `${UPCOMING_HOLIDAY.name} rotation needs planning.`, tone: 'info', timestamp: minutesAgo(26 * 60), read: true, path: '/roster' },
  { id: 'nt-5', title: 'New brand onboarded', description: 'Mirelle Haircare joined Pod Vertex for CS and ACC.', tone: 'info', timestamp: minutesAgo(29 * 60), read: true, path: '/brands/BR-112' },
]

/** Attendance for the last 7 days, oldest first (scheduled vs present). */
export const ATTENDANCE_LAST_7_DAYS: Array<{ scheduled: number; present: number }> = [
  { scheduled: 28, present: 27 },
  { scheduled: 27, present: 25 },
  { scheduled: 29, present: 28 },
  { scheduled: 24, present: 23 },
  { scheduled: 22, present: 22 },
  { scheduled: 28, present: 26 },
  { scheduled: 28, present: 26 },
]
