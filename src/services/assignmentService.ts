/**
 * Brand ↔ employee ↔ process assignments.
 *
 * Assignments are stored on employee records (one employee database); this
 * service owns every operation that must keep brands and employees in sync,
 * and enforces the assignment rules:
 *   • the brand must exist and run the process,
 *   • the employee must exist and not be inactive,
 *   • an employee can't be assigned to the same brand process twice.
 */
import { processesFor } from '@/lib/assignments'
import type { Brand, BrandAssignment, BrandInput, Employee, OperatingSchedule, Process, ProcessInput } from '@/types/domain'
import { brandService } from './brandService'
import { employeeService } from './employeeService'
import { leaveService } from './leaveService'
import { leaveTypeService } from './leaveTypeService'
import { podService } from './podService'
import { processService } from './processService'
import { rosterDraftService } from './rosterDraftService'
import { rosterPlanService } from './rosterPlanService'

export class AssignmentError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'AssignmentError'
  }
}

/** A brand running a process, as edited from the process form. */
export interface ProcessBrandLink {
  brandId: string
  minStaff: number
  /** `null` inherits the brand calendar. */
  schedule: OperatingSchedule | null
  employeeIds: string[]
}

export interface AssignResult {
  added: number
  /** Employees left unchanged, with the reason. */
  skipped: Array<{ employee: Employee; reason: string }>
}

const requireBrand = (brandId: string): Brand => {
  const brand = brandService.getById(brandId)
  if (!brand) throw new AssignmentError(`Brand ${brandId} no longer exists.`)
  return brand
}

const processName = (id: string) => processService.getById(id)?.name ?? id

/** Assignments with one brand's entry replaced (or removed when `processIds` is empty). */
function withBrandProcesses(employee: Pick<Employee, 'assignments'>, brandId: string, processIds: string[]): BrandAssignment[] {
  const others = employee.assignments.filter((a) => a.brandId !== brandId)
  if (processIds.length === 0) return others
  const index = employee.assignments.findIndex((a) => a.brandId === brandId)
  const entry = { brandId, processIds }
  if (index === -1) return [...others, entry]
  const next = [...employee.assignments]
  next[index] = entry
  return next
}

/** Validates that every process is run by the brand; returns the brand. */
function assertBrandRuns(brandId: string, processIds: string[]): Brand {
  const brand = requireBrand(brandId)
  if (processIds.length === 0) throw new AssignmentError('Select at least one process.')
  const runs = new Set(brand.processes.map((r) => r.processId))
  const invalid = processIds.filter((p) => !runs.has(p))
  if (invalid.length) throw new AssignmentError(`${brand.name} doesn't run ${invalid.map(processName).join(', ')}. Add the process to the brand first.`)
  const inactive = processIds.filter((p) => !processService.isActive(p))
  if (inactive.length) throw new AssignmentError(`${inactive.map(processName).join(', ')} is inactive. Activate the process before assigning employees.`)
  return brand
}

export const assignmentService = {
  /** Employees with at least one process on the brand. */
  employeesOn: (brandId: string, employees: Employee[] = employeeService.list()) => employees.filter((e) => processesFor(e, brandId).length > 0),

  /** Employees handling a specific brand process. */
  employeesOnProcess: (brandId: string, processId: string, employees: Employee[] = employeeService.list()) =>
    employees.filter((e) => processesFor(e, brandId).includes(processId)),

  /**
   * Assigns several employees to one or more processes of a brand.
   * Existing assignments are kept; duplicates and invalid employees are skipped.
   */
  async assign(brandId: string, processIds: string[], employeeIds: string[]): Promise<AssignResult> {
    const brand = assertBrandRuns(brandId, processIds)
    if (employeeIds.length === 0) throw new AssignmentError('Select at least one employee.')

    const changes = new Map<string, BrandAssignment[]>()
    const result: AssignResult = { added: 0, skipped: [] }

    for (const id of new Set(employeeIds)) {
      const employee = employeeService.getById(id)
      if (!employee) throw new AssignmentError(`Employee ${id} no longer exists.`)
      if (employee.status === 'inactive') {
        result.skipped.push({ employee, reason: 'Inactive employees cannot be assigned.' })
        continue
      }
      const current = processesFor(employee, brandId)
      const missing = processIds.filter((p) => !current.includes(p))
      if (missing.length === 0) {
        result.skipped.push({ employee, reason: `Already assigned to ${processIds.map(processName).join(', ')} on ${brand.name}.` })
        continue
      }
      changes.set(id, withBrandProcesses(employee, brandId, [...current, ...missing]))
      result.added += missing.length
    }

    if (changes.size === 0) {
      throw new AssignmentError(result.skipped.length === 1 ? result.skipped[0].reason : 'All selected employees are already assigned or inactive.')
    }
    await employeeService.setAssignments(changes)
    return result
  },

  /** Replaces the processes an employee handles for a brand (empty removes them from the brand). */
  async setResponsibilities(brandId: string, employeeId: string, processIds: string[]): Promise<void> {
    if (processIds.length) assertBrandRuns(brandId, processIds)
    else requireBrand(brandId)
    const employee = employeeService.getById(employeeId)
    if (!employee) throw new AssignmentError(`Employee ${employeeId} no longer exists.`)
    if (employee.status === 'inactive' && processIds.some((p) => !processesFor(employee, brandId).includes(p))) {
      throw new AssignmentError('Inactive employees cannot take on new processes.')
    }
    await employeeService.setAssignments(new Map([[employeeId, withBrandProcesses(employee, brandId, [...new Set(processIds)])]]))
  },

  /** Removes an employee from one process of a brand, or from the brand entirely. */
  async unassign(brandId: string, employeeId: string, processId?: string): Promise<void> {
    const employee = employeeService.getById(employeeId)
    if (!employee) return
    const remaining = processId ? processesFor(employee, brandId).filter((p) => p !== processId) : []
    await employeeService.setAssignments(new Map([[employeeId, withBrandProcesses(employee, brandId, remaining)]]))
  },

  /** Assignments that would be dropped if the brand stopped running these processes. */
  impactOfRemovingProcesses(brandId: string, processIds: string[]): Array<{ employee: Employee; processIds: string[] }> {
    return employeeService
      .list()
      .map((employee) => ({ employee, processIds: processesFor(employee, brandId).filter((p) => processIds.includes(p)) }))
      .filter((x) => x.processIds.length > 0)
  },

  /** Updates a brand and drops assignments for any processes it no longer runs. */
  async updateBrand(id: string, input: BrandInput): Promise<Brand> {
    const before = requireBrand(id)
    const kept = new Set(input.processes.map((r) => r.processId))
    const removed = before.processes.map((r) => r.processId).filter((p) => !kept.has(p))
    const updated = await brandService.update(id, input)
    if (removed.length) await pruneBrand(id, removed)
    return updated
  },

  /** Stops running a process on a brand and removes the related assignments. */
  async removeProcessFromBrand(brandId: string, processId: string): Promise<void> {
    const brand = requireBrand(brandId)
    if (brand.processes.length <= 1) throw new AssignmentError('A brand must run at least one process.')
    await assignmentService.updateBrand(brandId, { ...brand, processes: brand.processes.filter((r) => r.processId !== processId) })
  },

  /** Deletes a brand and removes it from every employee's assignments. */
  async deleteBrand(brandId: string): Promise<void> {
    await pruneBrand(brandId)
    await brandService.remove(brandId)
  },

  /* ------------------------- Process-centric ops ------------------------ */

  /** Brands running a process, with their brand-specific rule. */
  brandsRunning: (processId: string, brands: Brand[] = brandService.list()) =>
    brands.flatMap((brand) => {
      const rule = brand.processes.find((r) => r.processId === processId)
      return rule ? [{ brand, rule }] : []
    }),

  /** Brands that would be left without any process if this one were removed. */
  soleProcessBrands: (processId: string): Brand[] =>
    brandService.list().filter((b) => b.processes.length === 1 && b.processes[0].processId === processId),

  /** Adds a process to several brands, each with the same initial rule. Duplicates are refused. */
  async linkBrands(processId: string, brandIds: string[], rule: { minStaff: number; schedule: OperatingSchedule | null }): Promise<void> {
    const process = processService.getById(processId)
    if (!process) throw new AssignmentError('This process no longer exists.')
    if (process.status !== 'active') throw new AssignmentError(`${process.name} is inactive. Activate it before adding brands.`)
    if (brandIds.length === 0) throw new AssignmentError('Select at least one brand.')
    for (const id of brandIds) {
      const brand = requireBrand(id)
      if (brand.processes.some((r) => r.processId === processId)) throw new AssignmentError(`${brand.name} already runs ${process.name}.`)
    }
    for (const id of brandIds) await brandService.upsertProcessRule(id, { processId, minStaff: rule.minStaff, schedule: rule.schedule })
  },

  /**
   * Creates or updates a process together with its brand links and the
   * employees assigned per brand. Everything is validated before any write.
   */
  async saveProcess(input: ProcessInput, links: ProcessBrandLink[], existingId?: string): Promise<Process> {
    // ---- validate ----
    const seen = new Set<string>()
    for (const link of links) {
      const brand = requireBrand(link.brandId)
      if (seen.has(link.brandId)) throw new AssignmentError(`${brand.name} is listed twice.`)
      seen.add(link.brandId)
      if (link.minStaff < 1) throw new AssignmentError(`Minimum staff for ${brand.name} must be at least 1.`)
      for (const employeeId of link.employeeIds) {
        const e = employeeService.getById(employeeId)
        if (!e) throw new AssignmentError(`Employee ${employeeId} no longer exists.`)
        const alreadyOn = existingId ? processesFor(e, link.brandId).includes(existingId) : false
        if (e.status === 'inactive' && !alreadyOn) throw new AssignmentError(`${e.name} is inactive and can't be assigned.`)
      }
    }
    const unlinked = existingId ? assignmentService.brandsRunning(existingId).filter(({ brand }) => !seen.has(brand.id)) : []
    const orphaned = unlinked.filter(({ brand }) => brand.processes.length === 1)
    if (orphaned.length) {
      throw new AssignmentError(`${orphaned.map(({ brand }) => brand.name).join(', ')} only run${orphaned.length === 1 ? 's' : ''} this process — a brand needs at least one process.`)
    }
    if (input.status !== 'active' && links.some((l) => l.employeeIds.length > 0) && !existingId) {
      throw new AssignmentError('Create the process as Active to assign employees.')
    }

    // ---- write: process ----
    const process = existingId ? await processService.update(existingId, input) : await processService.create(input)
    const pid = process.id

    // ---- write: brand rules ----
    for (const { brand } of unlinked) {
      await brandService.update(brand.id, { ...brand, processes: brand.processes.filter((r) => r.processId !== pid) })
    }
    for (const link of links) await brandService.upsertProcessRule(link.brandId, { processId: pid, minStaff: link.minStaff, schedule: link.schedule })

    // ---- write: employee assignments (single store write) ----
    const changes = new Map<string, BrandAssignment[]>()
    const linkByBrand = new Map(links.map((l) => [l.brandId, new Set(l.employeeIds)]))
    const unlinkedIds = new Set(unlinked.map(({ brand }) => brand.id))
    for (const e of employeeService.list()) {
      let next = e.assignments
      for (const brandId of new Set([...linkByBrand.keys(), ...unlinkedIds])) {
        const current = processesFor({ assignments: next }, brandId)
        const wanted = linkByBrand.get(brandId)?.has(e.id) ?? false
        const has = current.includes(pid)
        if (wanted && !has) next = withBrandProcesses({ ...e, assignments: next }, brandId, [...current, pid])
        if (!wanted && has) next = withBrandProcesses({ ...e, assignments: next }, brandId, current.filter((p) => p !== pid))
      }
      if (next !== e.assignments) changes.set(e.id, next)
    }
    await employeeService.setAssignments(changes)
    return process
  },

  /** What deleting a process would remove. */
  impactOfDeletingProcess(processId: string) {
    const employees = employeeService.list()
    return {
      brands: assignmentService.brandsRunning(processId).map(({ brand }) => brand),
      blockingBrands: assignmentService.soleProcessBrands(processId),
      assigned: employees.filter((e) => e.assignments.some((a) => a.processIds.includes(processId))),
      trained: employees.filter((e) => e.processIds.includes(processId)),
    }
  },

  /** Deletes a process from the catalogue, every brand and every employee. */
  async deleteProcess(processId: string): Promise<void> {
    const blocking = assignmentService.soleProcessBrands(processId)
    if (blocking.length) {
      throw new AssignmentError(`${blocking.map((b) => b.name).join(', ')} only run${blocking.length === 1 ? 's' : ''} this process. Add another process to ${blocking.length === 1 ? 'it' : 'them'} or delete the brand first.`)
    }
    for (const { brand } of assignmentService.brandsRunning(processId)) {
      await brandService.update(brand.id, { ...brand, processes: brand.processes.filter((r) => r.processId !== processId) })
    }
    await employeeService.removeProcess(processId)
    await podService.removeProcess(processId)
    await processService.remove(processId)
  },

  /** Restores processes, brands, pods and employees to the demo dataset together (they reference each other). */
  async resetDemoWorkspace(): Promise<void> {
    processService.reset()
    brandService.reset()
    podService.reset()
    await employeeService.resetToSampleData()
    leaveTypeService.reset()
    leaveService.reset()
    rosterPlanService.reset()
    rosterDraftService.reset()
  },
}

/** Removes the given processes (or the whole brand when omitted) from all employees. */
async function pruneBrand(brandId: string, processIds?: string[]) {
  const changes = new Map<string, BrandAssignment[]>()
  for (const e of employeeService.list()) {
    const current = processesFor(e, brandId)
    if (current.length === 0) continue
    const remaining = processIds ? current.filter((p) => !processIds.includes(p)) : []
    if (remaining.length !== current.length) changes.set(e.id, withBrandProcesses(e, brandId, remaining))
  }
  await employeeService.setAssignments(changes)
}
