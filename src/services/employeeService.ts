/**
 * Employee data service.
 *
 * Prototype implementation persisted to localStorage. Mutations are async so
 * the UI already awaits them — swapping the bodies for Supabase calls
 * (`supabase.from('employees')…`) will not change any component.
 */
import { normaliseAssignments, withAssignedSkills } from '@/lib/assignments'
import type { BrandAssignment, Employee, EmployeeInput } from '@/types/domain'
import { brandService } from './brandService'
import { buildEmployeeSeed } from './demo/employeeSeed'
import { createPersistentStore } from './persistentStore'
import { podService } from './podService'

/** v2: brand staffing moved from `brandIds` to per-brand process `assignments`. */
const STORAGE_KEY = 'rostrix:employees:v2'
try {
  window.localStorage.removeItem('rostrix:employees:v1')
} catch {
  /* storage unavailable */
}

function isEmployeeList(value: unknown): value is Employee[] {
  return (
    Array.isArray(value) &&
    value.every(
      (e) =>
        e &&
        typeof e === 'object' &&
        typeof e.id === 'string' &&
        typeof e.name === 'string' &&
        Array.isArray(e.assignments) &&
        Array.isArray(e.processIds) &&
        Array.isArray(e.weeklyOff),
    )
  )
}

const store = createPersistentStore<Employee[]>(STORAGE_KEY, buildEmployeeSeed, isEmployeeList)

/** Thrown for business-rule violations; `field` lets forms highlight the input. */
export class EmployeeValidationError extends Error {
  readonly field: keyof EmployeeInput

  constructor(field: keyof EmployeeInput, message: string) {
    super(message)
    this.name = 'EmployeeValidationError'
    this.field = field
  }
}

const normalise = (value: string) => value.trim().toLowerCase()

function assertUnique(input: EmployeeInput, excludeId?: string) {
  const others = store.get().filter((e) => e.id !== excludeId)
  if (others.some((e) => normalise(e.id) === normalise(input.id))) {
    throw new EmployeeValidationError('id', `Employee ID ${input.id} is already in use.`)
  }
  if (others.some((e) => normalise(e.email) === normalise(input.email))) {
    throw new EmployeeValidationError('email', 'This email is already assigned to another employee.')
  }
}

/** Drops assignments to unknown brands / processes a brand doesn't run, merges duplicates. */
const cleanAssignments = (list: BrandAssignment[]) => normaliseAssignments(list, brandService.processIdsOf)

const clean = (input: EmployeeInput): EmployeeInput => {
  const assignments = cleanAssignments(input.assignments)
  return {
    ...input,
    assignments,
    processIds: withAssignedSkills(input.processIds, assignments),
    id: input.id.trim().toUpperCase(),
    name: input.name.trim().replace(/\s+/g, ' '),
    email: input.email.trim().toLowerCase(),
    phone: input.phone.trim(),
    location: input.location.trim(),
    podLeadId: input.designation === 'Pod Lead' ? null : input.podLeadId,
  }
}

export const employeeService = {
  /* ---------------------------- Reads (sync) ---------------------------- */
  list: (): Employee[] => store.get(),
  getById: (id: string): Employee | undefined => store.get().find((e) => e.id === id),
  subscribe: store.subscribe,

  isIdTaken: (id: string, excludeId?: string) => store.get().some((e) => e.id !== excludeId && normalise(e.id) === normalise(id)),
  isEmailTaken: (email: string, excludeId?: string) => store.get().some((e) => e.id !== excludeId && normalise(e.email) === normalise(email)),

  /** Next sequential ID (EMP-####) after the highest existing one. */
  nextId(): string {
    const max = store.get().reduce((m, e) => Math.max(m, Number(e.id.replace(/\D/g, '')) || 0), 1000)
    return `EMP-${max + 1}`
  },

  /** Employees who report to the given pod lead. */
  getDirectReports: (leadId: string): Employee[] => store.get().filter((e) => e.podLeadId === leadId),

  /* --------------------------- Writes (async) --------------------------- */
  async create(input: EmployeeInput): Promise<Employee> {
    const data = clean(input)
    assertUnique(data)
    const now = new Date().toISOString()
    const employee: Employee = { ...data, createdAt: now, updatedAt: now }
    store.set([...store.get(), employee])
    return employee
  },

  async update(id: string, input: EmployeeInput): Promise<Employee> {
    const existing = store.get().find((e) => e.id === id)
    if (!existing) throw new Error(`Employee ${id} not found.`)
    const data = clean({ ...input, id })
    assertUnique(data, id)
    const led = podService.ledBy(id)
    if (led && data.podId !== existing.podId && existing.podId === led.id) {
      throw new EmployeeValidationError('podId', `${existing.name} leads Pod ${led.name}. Assign a new lead on the Pods page before moving them.`)
    }
    const updated: Employee = {
      ...existing,
      ...data,
      updatedAt: new Date().toISOString(),
    }
    store.set(store.get().map((e) => (e.id === id ? updated : e)))
    return updated
  },

  /** Deletes an employee and detaches anyone who reported to them. */
  async remove(id: string): Promise<void> {
    const now = new Date().toISOString()
    store.set(
      store
        .get()
        .filter((e) => e.id !== id)
        .map((e) => (e.podLeadId === id ? { ...e, podLeadId: null, updatedAt: now } : e)),
    )
  },

  /**
   * Replaces assignments for several employees in a single write.
   * Assignments are normalised; assigned processes are added to skills.
   */
  async setAssignments(changes: ReadonlyMap<string, BrandAssignment[]>): Promise<void> {
    if (changes.size === 0) return
    const now = new Date().toISOString()
    store.set(
      store.get().map((e) => {
        const next = changes.get(e.id)
        if (!next) return e
        const assignments = cleanAssignments(next)
        return {
          ...e,
          assignments,
          processIds: withAssignedSkills(e.processIds, assignments),
          updatedAt: now,
        }
      }),
    )
  },

  /** Updates pod membership / reporting fields for several employees in one write. */
  async patchMany(changes: ReadonlyMap<string, Partial<Pick<Employee, 'podId' | 'podLeadId' | 'designation' | 'assignments'>>>): Promise<void> {
    if (changes.size === 0) return
    const now = new Date().toISOString()
    store.set(
      store.get().map((e) => {
        const patch = changes.get(e.id)
        if (!patch) return e
        const next = { ...e, ...patch, updatedAt: now }
        if (patch.assignments) next.assignments = cleanAssignments(patch.assignments)
        if (next.designation === 'Pod Lead') next.podLeadId = null
        return next
      }),
    )
  },

  /** Removes a deleted process from every employee's skills and brand assignments. */
  async removeProcess(processId: string): Promise<void> {
    const now = new Date().toISOString()
    store.set(
      store.get().map((e) => {
        const uses = e.processIds.includes(processId) || e.assignments.some((a) => a.processIds.includes(processId))
        if (!uses) return e
        const assignments = e.assignments
          .map((a) => ({ ...a, processIds: a.processIds.filter((p) => p !== processId) }))
          .filter((a) => a.processIds.length > 0)
        return { ...e, processIds: e.processIds.filter((p) => p !== processId), assignments, updatedAt: now }
      }),
    )
  },

  async resetToSampleData(): Promise<void> {
    store.reset()
  },
}
