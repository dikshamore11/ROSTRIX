/** Form model + validation for creating and editing processes. */
import { MAX_PROCESS_STAFF, PROCESS_CODE_RE } from '@/lib/processes'
import type { ProcessBrandLink } from '@/services/assignmentService'
import type { Brand, Employee, OperatingSchedule, Process, ProcessCategory, ProcessInput, ProcessPriority, ProcessStatus } from '@/types/domain'
import { processesFor } from '@/lib/assignments'

export interface LinkValues {
  brandId: string
  minStaff: number
  /** `null` inherits the brand calendar. */
  schedule: OperatingSchedule | null
  employeeIds: string[]
}

export interface ProcessFormValues {
  name: string
  shortName: string
  description: string
  category: ProcessCategory | ''
  status: ProcessStatus
  priority: ProcessPriority
  defaultMinStaff: string
  color: string
  links: LinkValues[]
}

export type ProcessFormErrors = Partial<Record<keyof ProcessFormValues, string>>

export function emptyProcessValues(color: string): ProcessFormValues {
  return { name: '', shortName: '', description: '', category: '', status: 'active', priority: 'medium', defaultMinStaff: '1', color, links: [] }
}

export function processValuesFrom(p: Process, brands: Brand[], employees: Employee[]): ProcessFormValues {
  return {
    name: p.name,
    shortName: p.shortName,
    description: p.description,
    category: p.category,
    status: p.status,
    priority: p.priority,
    defaultMinStaff: String(p.defaultMinStaff),
    color: p.color,
    links: brands.flatMap((b) => {
      const rule = b.processes.find((r) => r.processId === p.id)
      if (!rule) return []
      return [
        {
          brandId: b.id,
          minStaff: rule.minStaff,
          schedule: rule.schedule && { days: [...rule.schedule.days], holidayPolicy: rule.schedule.holidayPolicy },
          employeeIds: employees.filter((e) => processesFor(e, b.id).includes(p.id)).map((e) => e.id),
        },
      ]
    }),
  }
}

export function toProcessInput(v: ProcessFormValues): ProcessInput {
  return {
    name: v.name,
    shortName: v.shortName,
    description: v.description,
    category: v.category as ProcessCategory,
    status: v.status,
    priority: v.priority,
    defaultMinStaff: Number(v.defaultMinStaff),
    color: v.color,
  }
}

export const toLinks = (v: ProcessFormValues): ProcessBrandLink[] => v.links.map((l) => ({ ...l }))

interface Context {
  isNameTaken: (name: string) => boolean
  isCodeTaken: (code: string) => boolean
  /** Brands that only run this process (can't be unlinked). */
  soleProcessBrands: Brand[]
}

export function validateProcess(v: ProcessFormValues, ctx: Context): ProcessFormErrors {
  const e: ProcessFormErrors = {}
  const name = v.name.trim()
  if (!name) e.name = 'Process name is required.'
  else if (name.length < 3) e.name = 'Enter at least 3 characters.'
  else if (name.length > 40) e.name = 'Keep the name under 40 characters.'
  else if (ctx.isNameTaken(name)) e.name = 'Another process already uses this name.'

  const code = v.shortName.trim().toUpperCase()
  if (!code) e.shortName = 'Process code is required.'
  else if (!PROCESS_CODE_RE.test(code)) e.shortName = 'Use 2–6 uppercase letters or digits, starting with a letter.'
  else if (ctx.isCodeTaken(code)) e.shortName = `${code} is already used by another process.`

  if (v.description.length > 280) e.description = 'Keep the description under 280 characters.'
  if (!v.category) e.category = 'Select a category.'

  const min = Number(v.defaultMinStaff)
  if (!v.defaultMinStaff.trim()) e.defaultMinStaff = 'Minimum daily staffing is required.'
  else if (!Number.isInteger(min) || min < 1 || min > MAX_PROCESS_STAFF) e.defaultMinStaff = `Enter a whole number between 1 and ${MAX_PROCESS_STAFF}.`

  const orphaned = ctx.soleProcessBrands.filter((b) => !v.links.some((l) => l.brandId === b.id))
  if (orphaned.length) e.links = `${orphaned.map((b) => b.name).join(', ')} only run${orphaned.length === 1 ? 's' : ''} this process and can't be removed.`
  else if (v.links.some((l) => l.schedule && l.schedule.days.length === 0)) e.links = 'Custom brand calendars need at least one operating day.'
  return e
}
