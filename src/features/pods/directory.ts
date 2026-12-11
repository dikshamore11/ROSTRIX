/** Pure filtering / sorting for the pod directory. */
import type { PodOverview } from '@/services/podMetrics'
import type { PodStatus } from '@/types/domain'

export type PodSortKey = 'name-asc' | 'size-desc' | 'brands-desc' | 'coverage-asc' | 'leave-desc'
export type PodHealthFilter = '' | 'attention' | 'no_lead' | 'healthy'

export const POD_SORT_OPTIONS: ReadonlyArray<{ value: PodSortKey; label: string }> = [
  { value: 'name-asc', label: 'Name (A–Z)' },
  { value: 'size-desc', label: 'Largest team' },
  { value: 'brands-desc', label: 'Most brands' },
  { value: 'coverage-asc', label: 'Coverage (lowest first)' },
  { value: 'leave-desc', label: 'Most on leave' },
]

export const POD_HEALTH_OPTIONS: ReadonlyArray<{ value: Exclude<PodHealthFilter, ''>; label: string }> = [
  { value: 'attention', label: 'Needs attention' },
  { value: 'no_lead', label: 'No pod lead' },
  { value: 'healthy', label: 'Healthy' },
]

export interface PodFilters {
  q: string
  status: PodStatus | ''
  health: PodHealthFilter
  brand: string
  process: string
}

export const EMPTY_POD_FILTERS: PodFilters = { q: '', status: '', health: '', brand: '', process: '' }

export function filterPods(rows: PodOverview[], f: PodFilters): PodOverview[] {
  const terms = f.q.toLowerCase().trim().split(/\s+/).filter(Boolean)
  return rows.filter((o) => {
    if (f.status && o.pod.status !== f.status) return false
    if (f.health === 'attention' && o.issues.length === 0) return false
    if (f.health === 'healthy' && o.issues.length > 0) return false
    if (f.health === 'no_lead' && o.lead) return false
    if (f.brand && !o.brands.some((b) => b.id === f.brand)) return false
    if (f.process && !o.processIds.includes(f.process)) return false
    if (terms.length) {
      const haystack = `${o.pod.name} ${o.pod.code} ${o.pod.description} ${o.lead?.name ?? ''} ${o.members.map((e) => e.name).join(' ')} ${o.brands.map((b) => b.name).join(' ')}`.toLowerCase()
      return terms.every((t) => haystack.includes(t))
    }
    return true
  })
}

export function sortPods(rows: PodOverview[], sort: PodSortKey): PodOverview[] {
  const byName = (a: PodOverview, b: PodOverview) => a.pod.name.localeCompare(b.pod.name)
  const sorted = [...rows]
  switch (sort) {
    case 'name-asc':
      return sorted.sort(byName)
    case 'size-desc':
      return sorted.sort((a, b) => b.members.length - a.members.length || byName(a, b))
    case 'brands-desc':
      return sorted.sort((a, b) => b.brands.length - a.brands.length || byName(a, b))
    case 'coverage-asc':
      return sorted.sort((a, b) => (a.coverage ?? Infinity) - (b.coverage ?? Infinity) || byName(a, b))
    case 'leave-desc':
      return sorted.sort((a, b) => b.onLeave.length - a.onLeave.length || byName(a, b))
  }
}
