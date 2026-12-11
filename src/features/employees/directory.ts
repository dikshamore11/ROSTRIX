/** Pure filtering / sorting logic for the employee directory. */
import { brandIdsOf, isAssignedTo } from '@/lib/assignments'
import { findBrand } from '@/services/catalogService'
import type { Designation, Employee, EmploymentStatus } from '@/types/domain'

export type SortKey = 'name-asc' | 'name-desc' | 'joined-desc' | 'joined-asc' | 'id-asc' | 'id-desc'
export type ViewMode = 'table' | 'grid'

export const SORT_OPTIONS: ReadonlyArray<{ value: SortKey; label: string }> = [
  { value: 'name-asc', label: 'Name (A–Z)' },
  { value: 'name-desc', label: 'Name (Z–A)' },
  { value: 'joined-desc', label: 'Joining date (newest)' },
  { value: 'joined-asc', label: 'Joining date (oldest)' },
  { value: 'id-asc', label: 'Employee ID (ascending)' },
  { value: 'id-desc', label: 'Employee ID (descending)' },
]

export interface DirectoryFilters {
  q: string
  pod: string
  status: EmploymentStatus | ''
  role: Designation | ''
  brand: string
}

export const EMPTY_FILTERS: DirectoryFilters = { q: '', pod: '', status: '', role: '', brand: '' }

export function filterEmployees(list: Employee[], f: DirectoryFilters): Employee[] {
  const terms = f.q.toLowerCase().trim().split(/\s+/).filter(Boolean)
  return list.filter((e) => {
    if (f.pod && e.podId !== f.pod) return false
    if (f.status && e.status !== f.status) return false
    if (f.role && e.designation !== f.role) return false
    if (f.brand && !isAssignedTo(e, f.brand)) return false
    if (terms.length) {
      const haystack = `${e.name} ${e.id} ${e.email}`.toLowerCase()
      return terms.every((t) => haystack.includes(t))
    }
    return true
  })
}

const idNumber = (id: string) => Number(id.replace(/\D/g, '')) || 0

export function sortEmployees(list: Employee[], sort: SortKey): Employee[] {
  const sorted = [...list]
  const byName = (a: Employee, b: Employee) => a.name.localeCompare(b.name)
  switch (sort) {
    case 'name-asc':
      return sorted.sort(byName)
    case 'name-desc':
      return sorted.sort((a, b) => byName(b, a))
    case 'joined-desc':
      return sorted.sort((a, b) => b.joiningDate.localeCompare(a.joiningDate) || byName(a, b))
    case 'joined-asc':
      return sorted.sort((a, b) => a.joiningDate.localeCompare(b.joiningDate) || byName(a, b))
    case 'id-asc':
      return sorted.sort((a, b) => idNumber(a.id) - idNumber(b.id))
    case 'id-desc':
      return sorted.sort((a, b) => idNumber(b.id) - idNumber(a.id))
  }
}

export const brandNames = (e: Employee) => brandIdsOf(e).map((id) => findBrand(id)?.name ?? id)
