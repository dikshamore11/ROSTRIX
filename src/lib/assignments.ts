/** Pure helpers over Employee.assignments (the single source of brand staffing). */
import type { BrandAssignment, Employee } from '@/types/domain'

/** Brands the employee works on, in assignment order. */
export const brandIdsOf = (e: Pick<Employee, 'assignments'>): string[] => e.assignments.map((a) => a.brandId)

/** Processes the employee handles for one brand (empty if not assigned). */
export const processesFor = (e: Pick<Employee, 'assignments'>, brandId: string): string[] =>
  e.assignments.find((a) => a.brandId === brandId)?.processIds ?? []

export const isAssignedTo = (e: Pick<Employee, 'assignments'>, brandId: string, processId?: string): boolean => {
  const processes = processesFor(e, brandId)
  return processId ? processes.includes(processId) : processes.length > 0
}

/**
 * Normalises assignments: merges duplicate brands, de-duplicates processes,
 * drops empty entries and (optionally) processes a brand no longer runs.
 */
export function normaliseAssignments(list: BrandAssignment[], brandProcesses?: (brandId: string) => string[] | undefined): BrandAssignment[] {
  const merged = new Map<string, string[]>()
  for (const a of list) {
    const allowed = brandProcesses?.(a.brandId)
    if (brandProcesses && !allowed) continue // brand no longer exists
    const current = merged.get(a.brandId) ?? []
    for (const p of a.processIds) {
      if (!current.includes(p) && (!allowed || allowed.includes(p))) current.push(p)
    }
    merged.set(a.brandId, current)
  }
  return [...merged].filter(([, p]) => p.length > 0).map(([brandId, processIds]) => ({ brandId, processIds }))
}

/** Skills ∪ assigned processes — an employee is always trained on what they're assigned. */
export function withAssignedSkills(processIds: string[], assignments: BrandAssignment[]): string[] {
  const result = [...new Set(processIds)]
  for (const a of assignments) for (const p of a.processIds) if (!result.includes(p)) result.push(p)
  return result
}
