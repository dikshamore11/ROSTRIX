/** Demo leave types and leave requests (dates relative to today). */
import type { ApprovalStatus, LeaveTypeConfig } from '@/types/domain'
import { addDays, toIsoDate } from '@/utils/date'

const created = '2024-01-01T09:00:00.000Z'

export function buildLeaveTypeSeed(): LeaveTypeConfig[] {
  const t = (p: Omit<LeaveTypeConfig, 'active' | 'createdAt' | 'updatedAt'>): LeaveTypeConfig => ({
    ...p,
    active: true,
    createdAt: created,
    updatedAt: created,
  })
  return [
    t({
      id: 'casual',
      name: 'Casual Leave',
      code: 'CL',
      description: 'Short personal time off, planned in advance.',
      color: '#6366f1',
      paid: true,
      backdateDays: 0,
      maxDaysPerRequest: 3,
      annualAllowance: 12,
    }),
    t({
      id: 'sick',
      name: 'Sick Leave',
      code: 'SL',
      description: 'Illness or medical care. Can be recorded after the fact.',
      color: '#ef4444',
      paid: true,
      backdateDays: 7,
      maxDaysPerRequest: 12,
      annualAllowance: 12,
    }),
    t({
      id: 'earned',
      name: 'Earned Leave',
      code: 'EL',
      description: 'Accrued vacation for longer planned breaks.',
      color: '#10b981',
      paid: true,
      backdateDays: 0,
      maxDaysPerRequest: 20,
      annualAllowance: 24,
    }),
    t({
      id: 'emergency',
      name: 'Emergency Leave',
      code: 'EML',
      description: 'Unplanned urgent situations; may start before it is recorded.',
      color: '#f59e0b',
      paid: true,
      backdateDays: 3,
      maxDaysPerRequest: 3,
      annualAllowance: 5,
    }),
    t({
      id: 'unpaid',
      name: 'Unpaid Leave',
      code: 'UL',
      description: 'Time off without pay once paid allowances are used.',
      color: '#64748b',
      paid: false,
      backdateDays: 0,
      maxDaysPerRequest: 30,
      annualAllowance: null,
    }),    t({
      id: 'comp_off',
      name: 'Compensatory Off',
      code: 'CO',
      description: 'A day off in lieu of working a public holiday or a weekly off.',
      color: '#14b8a6',
      paid: true,
      backdateDays: 7,
      maxDaysPerRequest: 2,
      annualAllowance: null,
    }),
  ]
}

/** Seed rows before working days are calculated against each employee's calendar. */
export interface LeaveSeedRow {
  id: string
  employeeId: string
  typeId: string
  start: number
  end: number
  status: ApprovalStatus
  reason: string
  notes?: string
  /** Days before `start` the request was raised. */
  lead: number
  comment?: string
  decidedBy?: string
}

export const LEAVE_SEED_ROWS: LeaveSeedRow[] = [
  // Comp-offs earned by working a public holiday / weekly off.
  { id: 'LV-2090', employeeId: 'EMP-1009', typeId: 'comp_off', start: -9, end: -9, status: 'approved', reason: 'Comp-off for weekend sale cover.', lead: 4 },
  { id: 'LV-2091', employeeId: 'EMP-1008', typeId: 'comp_off', start: 5, end: 5, status: 'approved', reason: 'Comp-off for working a weekly off during the year-end sale.', lead: 6 },
  { id: 'LV-2092', employeeId: 'EMP-1022', typeId: 'comp_off', start: 20, end: 20, status: 'approved', reason: 'Comp-off for Christmas Day duty.', lead: 3 },
  { id: 'LV-2093', employeeId: 'EMP-1013', typeId: 'comp_off', start: 24, end: 24, status: 'pending', reason: 'Comp-off for New Year’s Day duty.', lead: 2 },
  // Past
  { id: 'LV-2015', employeeId: 'EMP-1018', typeId: 'earned', start: -70, end: -66, status: 'approved', reason: 'Annual vacation.', lead: 21 },
  { id: 'LV-2019', employeeId: 'EMP-1002', typeId: 'earned', start: -52, end: -48, status: 'approved', reason: 'Family trip to Goa.', lead: 30 },
  { id: 'LV-2020', employeeId: 'EMP-1026', typeId: 'earned', start: -45, end: -43, status: 'approved', reason: 'Wedding in the family.', lead: 25 },
  { id: 'LV-2022', employeeId: 'EMP-1021', typeId: 'casual', start: -40, end: -40, status: 'approved', reason: 'Personal errand after Sunday cover.', lead: 5 },
  { id: 'LV-2024', employeeId: 'EMP-1004', typeId: 'casual', start: -34, end: -33, status: 'approved', reason: 'House shifting.', lead: 7 },
  { id: 'LV-2025', employeeId: 'EMP-1001', typeId: 'casual', start: -30, end: -29, status: 'approved', reason: 'Child’s school annual day.', lead: 10 },
  { id: 'LV-2029', employeeId: 'EMP-1017', typeId: 'casual', start: -26, end: -26, status: 'approved', reason: 'Bank paperwork.', lead: 4 },
  { id: 'LV-2026', employeeId: 'EMP-1012', typeId: 'sick', start: -21, end: -21, status: 'approved', reason: 'Migraine.', lead: 0 },
  { id: 'LV-2028', employeeId: 'EMP-1005', typeId: 'sick', start: -15, end: -14, status: 'approved', reason: 'Seasonal flu.', lead: 0 },
  { id: 'LV-2030', employeeId: 'EMP-1030', typeId: 'unpaid', start: -12, end: -12, status: 'approved', reason: 'Personal commitment.', lead: 6 },
  {
    id: 'LV-2027',
    employeeId: 'EMP-1012',
    typeId: 'casual',
    start: -8,
    end: -7,
    status: 'rejected',
    reason: 'Overlapped with quarter-end peak.',
    lead: 6,
    comment: 'Quarter-end peak on Threadloom; please pick another week.',
  },
  { id: 'LV-2032', employeeId: 'EMP-1023', typeId: 'sick', start: -6, end: -6, status: 'approved', reason: 'Dental procedure.', lead: 2 },
  { id: 'LV-2034', employeeId: 'EMP-1003', typeId: 'casual', start: -3, end: -2, status: 'approved', reason: 'Cousin’s engagement.', lead: 9 },
  // Ongoing
  {
    id: 'LV-2031',
    employeeId: 'EMP-1014',
    typeId: 'earned',
    start: -10,
    end: 12,
    status: 'approved',
    reason: 'Paternity support — newborn care.',
    lead: 20,
    comment: 'Congratulations! Cover arranged within Nova.',
  },
  {
    id: 'LV-2033',
    employeeId: 'EMP-1029',
    typeId: 'sick',
    start: -5,
    end: 9,
    status: 'approved',
    reason: 'Post-surgery recovery.',
    lead: 0,
    notes: 'Medical certificate shared with HR.',
  },
  {
    id: 'LV-2035',
    employeeId: 'EMP-1030',
    typeId: 'emergency',
    start: -1,
    end: 0,
    status: 'approved',
    reason: 'Family medical emergency.',
    lead: 0,
    decidedBy: 'Karan Mehta',
  },
  { id: 'LV-2041', employeeId: 'EMP-1004', typeId: 'sick', start: 0, end: 1, status: 'approved', reason: 'Viral fever, doctor advised rest.', lead: 0 },
  { id: 'LV-2042', employeeId: 'EMP-1017', typeId: 'casual', start: 0, end: 2, status: 'approved', reason: 'Family function out of town.', lead: 8 },
  // Upcoming
  { id: 'LV-2036', employeeId: 'EMP-1020', typeId: 'casual', start: 1, end: 2, status: 'approved', reason: 'Visiting parents.', lead: 6 },
  {
    id: 'LV-2037',
    employeeId: 'EMP-1019',
    typeId: 'casual',
    start: 1,
    end: 1,
    status: 'rejected',
    reason: 'Personal work.',
    lead: 3,
    comment: 'Tailtide is short on ACC that day — Divya is already off.',
  },
  { id: 'LV-2043', employeeId: 'EMP-1012', typeId: 'casual', start: 2, end: 3, status: 'pending', reason: 'Personal errands.', lead: 4 },
  { id: 'LV-2038', employeeId: 'EMP-1011', typeId: 'earned', start: 3, end: 5, status: 'approved', reason: 'Short trip to Coorg.', lead: 18 },
  { id: 'LV-2044', employeeId: 'EMP-1021', typeId: 'earned', start: 3, end: 7, status: 'pending', reason: 'Planned vacation.', lead: 12 },
  { id: 'LV-2045', employeeId: 'EMP-1028', typeId: 'casual', start: 4, end: 4, status: 'approved', reason: 'Personal appointment.', lead: 5 },
  { id: 'LV-2046', employeeId: 'EMP-1002', typeId: 'casual', start: 5, end: 6, status: 'pending', reason: 'Sibling wedding preparations.', lead: 6 },
  { id: 'LV-2039', employeeId: 'EMP-1006', typeId: 'casual', start: 8, end: 9, status: 'pending', reason: 'Moving to a new flat.', lead: 4 },
  { id: 'LV-2048', employeeId: 'EMP-1019', typeId: 'earned', start: 9, end: 13, status: 'pending', reason: 'Year-end holiday with family.', lead: 15 },
  { id: 'LV-2049', employeeId: 'EMP-1025', typeId: 'unpaid', start: 11, end: 11, status: 'pending', reason: 'Relocation paperwork.', lead: 7 },
  { id: 'LV-2050', employeeId: 'EMP-1007', typeId: 'earned', start: 14, end: 18, status: 'approved', reason: 'Annual vacation.', lead: 30 },
  {
    id: 'LV-2047',
    employeeId: 'EMP-1032',
    typeId: 'sick',
    start: 6,
    end: 8,
    status: 'rejected',
    reason: 'Planned minor procedure.',
    lead: 9,
    comment: 'Please re-apply as Earned leave — planned procedures are not sick leave.',
  },
  { id: 'LV-2051', employeeId: 'EMP-1027', typeId: 'earned', start: 16, end: 19, status: 'pending', reason: 'Trip to Rajasthan.', lead: 10 },
  { id: 'LV-2052', employeeId: 'EMP-1033', typeId: 'earned', start: 20, end: 24, status: 'approved', reason: 'Year-end break.', lead: 25 },
]

export const seedDate = (offset: number) => toIsoDate(addDays(new Date(), offset))

/** Request timestamp `lead` days before the start date at 10:30, never later than yesterday. */
export function seedRequestedAt(start: number, lead: number): string {
  const offset = Math.min(start - lead, -((lead % 6) + 1))
  const d = addDays(new Date(), offset)
  d.setHours(10, 30, 0, 0)
  return d.toISOString()
}
