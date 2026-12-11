/** Pure filtering / sorting for the brand directory. */
import type { BrandCoverage } from '@/services/coverageService'
import type { Brand, BrandStatus, Employee } from '@/types/domain'

export interface BrandRow {
  brand: Brand
  coverage: BrandCoverage
  /** Non-inactive employees assigned to the brand. */
  staff: Employee[]
}

export type BrandSortKey = 'name-asc' | 'name-desc' | 'coverage-asc' | 'coverage-desc' | 'staff-desc' | 'id-asc'
export type BrandViewMode = 'table' | 'grid'

export const BRAND_SORT_OPTIONS: ReadonlyArray<{ value: BrandSortKey; label: string }> = [
  { value: 'name-asc', label: 'Name (A–Z)' },
  { value: 'name-desc', label: 'Name (Z–A)' },
  { value: 'coverage-asc', label: 'Coverage (lowest first)' },
  { value: 'coverage-desc', label: 'Coverage (highest first)' },
  { value: 'staff-desc', label: 'Most employees' },
  { value: 'id-asc', label: 'Brand ID' },
]

export interface BrandFilters {
  q: string
  industry: string
  status: BrandStatus | ''
  pod: string
  process: string
  /** '1' = only brands with understaffed / at-risk processes. */
  attention: '' | '1'
}

export const EMPTY_BRAND_FILTERS: BrandFilters = { q: '', industry: '', status: '', pod: '', process: '', attention: '' }

export function filterBrands(rows: BrandRow[], f: BrandFilters): BrandRow[] {
  const terms = f.q.toLowerCase().trim().split(/\s+/).filter(Boolean)
  return rows.filter(({ brand, coverage }) => {
    if (f.industry && brand.industry !== f.industry) return false
    if (f.status && brand.status !== f.status) return false
    if (f.pod && brand.podId !== f.pod) return false
    if (f.process && !brand.processes.some((r) => r.processId === f.process)) return false
    if (f.attention && coverage.understaffed.length === 0) return false
    if (terms.length) {
      const haystack = `${brand.name} ${brand.id} ${brand.industry}`.toLowerCase()
      return terms.every((t) => haystack.includes(t))
    }
    return true
  })
}

const coverageValue = (r: BrandRow) => r.coverage.percent ?? Number.POSITIVE_INFINITY

export function sortBrands(rows: BrandRow[], sort: BrandSortKey): BrandRow[] {
  const byName = (a: BrandRow, b: BrandRow) => a.brand.name.localeCompare(b.brand.name)
  const sorted = [...rows]
  switch (sort) {
    case 'name-asc':
      return sorted.sort(byName)
    case 'name-desc':
      return sorted.sort((a, b) => byName(b, a))
    case 'coverage-asc':
      return sorted.sort((a, b) => coverageValue(a) - coverageValue(b) || byName(a, b))
    case 'coverage-desc':
      return sorted.sort((a, b) => (b.coverage.percent ?? -1) - (a.coverage.percent ?? -1) || byName(a, b))
    case 'staff-desc':
      return sorted.sort((a, b) => b.staff.length - a.staff.length || byName(a, b))
    case 'id-asc':
      return sorted.sort((a, b) => a.brand.id.localeCompare(b.brand.id, undefined, { numeric: true }))
  }
}
