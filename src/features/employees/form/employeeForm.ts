/** Form model + validation for creating and editing employees. */
import type { BrandAssignment, Designation, Employee, EmployeeInput, EmploymentStatus, ShiftId, Weekday } from '@/types/domain'
import { settingsService } from '@/services/settingsService'
import { addDays, toIsoDate } from '@/utils/date'

export interface EmployeeFormValues {
  name: string
  id: string
  email: string
  phone: string
  designation: Designation | ''
  podId: string
  podLeadId: string
  joiningDate: string
  status: EmploymentStatus
  processIds: string[]
  assignments: BrandAssignment[]
  weeklyOff: Weekday[]
  shift: ShiftId
  location: string
}

export type FormErrors = Partial<Record<keyof EmployeeFormValues, string>>

export function emptyFormValues(nextId: string): EmployeeFormValues {
  return {
    name: '',
    id: nextId,
    email: '',
    phone: '',
    designation: '',
    podId: '',
    podLeadId: '',
    joiningDate: toIsoDate(new Date()),
    status: 'active',
    processIds: [],
    assignments: [],
    weeklyOff: [...settingsService.get().roster.defaultWeeklyOff],
    shift: 'general',
    location: '',
  }
}

export function formValuesFrom(e: Employee): EmployeeFormValues {
  return {
    name: e.name,
    id: e.id,
    email: e.email,
    phone: e.phone,
    designation: e.designation,
    podId: e.podId,
    podLeadId: e.podLeadId ?? '',
    joiningDate: e.joiningDate,
    status: e.status,
    processIds: [...e.processIds],
    assignments: e.assignments.map((a) => ({ ...a, processIds: [...a.processIds] })),
    weeklyOff: [...e.weeklyOff],
    shift: e.shift,
    location: e.location,
  }
}

export function toEmployeeInput(v: EmployeeFormValues): EmployeeInput {
  return {
    ...v,
    designation: v.designation as Designation,
    podLeadId: v.designation === 'Pod Lead' ? null : v.podLeadId || null,
  }
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
const ID_RE = /^EMP-\d{4,6}$/i
const PHONE_RE = /^(\+91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}$/
const NAME_RE = /^[\p{L}][\p{L}\s.'-]+$/u

interface ValidationContext {
  isIdTaken: (id: string) => boolean
  isEmailTaken: (email: string) => boolean
  /** True when the selected pod has at least one available pod lead. */
  podHasLead: boolean
  brandName: (id: string) => string
}

export function validateEmployee(v: EmployeeFormValues, ctx: ValidationContext): FormErrors {
  const e: FormErrors = {}
  const name = v.name.trim()

  if (!name) e.name = 'Full name is required.'
  else if (name.length < 3) e.name = 'Enter at least 3 characters.'
  else if (!NAME_RE.test(name)) e.name = 'Use letters, spaces, apostrophes or hyphens only.'

  if (!v.id.trim()) e.id = 'Employee ID is required.'
  else if (!ID_RE.test(v.id.trim())) e.id = 'Use the format EMP-1234.'
  else if (ctx.isIdTaken(v.id)) e.id = `${v.id.trim().toUpperCase()} is already assigned to another employee.`

  if (!v.email.trim()) e.email = 'Email is required.'
  else if (!EMAIL_RE.test(v.email.trim())) e.email = 'Enter a valid email address.'
  else if (ctx.isEmailTaken(v.email)) e.email = 'This email is already in use.'

  if (!v.phone.trim()) e.phone = 'Phone number is required.'
  else if (!PHONE_RE.test(v.phone.trim())) e.phone = 'Enter a valid 10-digit Indian mobile number.'

  if (!v.designation) e.designation = 'Select a designation.'
  if (!v.podId) e.podId = 'Assign the employee to a pod.'
  if (v.designation !== 'Pod Lead' && v.podId && ctx.podHasLead && !v.podLeadId) e.podLeadId = 'Select the pod lead this employee reports to.'

  if (!v.joiningDate) e.joiningDate = 'Joining date is required.'
  else if (v.joiningDate > toIsoDate(addDays(new Date(), 90))) e.joiningDate = 'Joining date cannot be more than 90 days ahead.'

  if (v.processIds.length === 0) e.processIds = 'Select at least one trained process.'
  const empty = v.assignments.find((a) => a.processIds.length === 0)
  if (empty) e.assignments = `Choose at least one process for ${ctx.brandName(empty.brandId)}.`
  if (v.weeklyOff.length === 0) e.weeklyOff = 'Choose at least one weekly off day.'
  else if (v.weeklyOff.length > 2) e.weeklyOff = 'A maximum of 2 weekly off days is allowed.'

  return e
}
