/** Pure filtering / sorting for the process directory. */
import { PROCESS_PRIORITY } from '@/lib/processes'
import type { ProcessOverview } from '@/services/coverageService'
import type { Process, ProcessCategory, ProcessPriority, ProcessStatus } from '@/types/domain'

export interface ProcessRow {
  process: Process
  overview: ProcessOverview
}

export type ProcessSortKey = 'name-asc' | 'code-asc' | 'priority' | 'brands-desc' | 'employees-desc' | 'coverage-asc'
export type CoverageFilter = '' | 'attention' | 'unstaffed' | 'unlinked' | 'healthy'

export const PROCESS_SORT_OPTIONS: ReadonlyArray<{ value: ProcessSortKey; label: string }> = [
  { value: 'name-asc', label: 'Name (A–Z)' },
  { value: 'code-asc', label: 'Process code' },
  { value: 'priority', label: 'Priority (critical first)' },
  { value: 'brands-desc', label: 'Most brands' },
  { value: 'employees-desc', label: 'Most employees' },
  { value: 'coverage-asc', label: 'Coverage (lowest first)' },
]

export const COVERAGE_FILTER_OPTIONS: ReadonlyArray<{ value: Exclude<CoverageFilter, ''>; label: string }> = [
  { value: 'attention', label: 'Needs attention' },
  { value: 'unstaffed', label: 'No employees' },
  { value: 'unlinked', label: 'No brands' },
  { value: 'healthy', label: 'Fully staffed' },
]

export interface ProcessFilters {
  q: string
  category: ProcessCategory | ''
  status: ProcessStatus | ''
  priority: ProcessPriority | ''
  coverage: CoverageFilter
  type: '' | 'standard' | 'custom'
}

export const EMPTY_PROCESS_FILTERS: ProcessFilters = { q: '', category: '', status: '', priority: '', coverage: '', type: '' }

export const needsAttention = (o: ProcessOverview) => o.status === 'understaffed' || o.status === 'unstaffed' || o.status === 'at_risk'

export function filterProcesses(rows: ProcessRow[], f: ProcessFilters): ProcessRow[] {
  const terms = f.q.toLowerCase().trim().split(/\s+/).filter(Boolean)
  return rows.filter(({ process: p, overview: o }) => {
    if (f.category && p.category !== f.category) return false
    if (f.status && p.status !== f.status) return false
    if (f.priority && p.priority !== f.priority) return false
    if (f.type === 'custom' && !p.custom) return false
    if (f.type === 'standard' && p.custom) return false
    if (f.coverage === 'attention' && !needsAttention(o)) return false
    if (f.coverage && f.coverage !== 'attention' && o.status !== f.coverage) return false
    if (terms.length) {
      const haystack = `${p.name} ${p.shortName} ${p.description}`.toLowerCase()
      return terms.every((t) => haystack.includes(t))
    }
    return true
  })
}

export function sortProcesses(rows: ProcessRow[], sort: ProcessSortKey): ProcessRow[] {
  const byName = (a: ProcessRow, b: ProcessRow) => a.process.name.localeCompare(b.process.name)
  const sorted = [...rows]
  switch (sort) {
    case 'name-asc':
      return sorted.sort(byName)
    case 'code-asc':
      return sorted.sort((a, b) => a.process.shortName.localeCompare(b.process.shortName))
    case 'priority':
      return sorted.sort((a, b) => PROCESS_PRIORITY[a.process.priority].rank - PROCESS_PRIORITY[b.process.priority].rank || byName(a, b))
    case 'brands-desc':
      return sorted.sort((a, b) => b.overview.links.length - a.overview.links.length || byName(a, b))
    case 'employees-desc':
      return sorted.sort((a, b) => b.overview.assigned.length - a.overview.assigned.length || byName(a, b))
    case 'coverage-asc':
      return sorted.sort((a, b) => (a.overview.percent ?? Infinity) - (b.overview.percent ?? Infinity) || byName(a, b))
  }
}
