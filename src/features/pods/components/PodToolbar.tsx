import { ArrowDownUp, Search, X } from 'lucide-react'
import { Select } from '@/components/ui/Select'
import { useBrands, useProcesses } from '@/hooks/useBrands'
import { POD_STATUS, POD_STATUSES } from '@/lib/pods'
import { POD_HEALTH_OPTIONS, POD_SORT_OPTIONS, type PodFilters, type PodSortKey } from '../directory'

interface Props {
  filters: PodFilters
  sort: PodSortKey
  activeFilterCount: number
  onFilter: (key: keyof PodFilters, value: string) => void
  onSort: (value: PodSortKey) => void
  onClear: () => void
}

export function PodToolbar({ filters, sort, activeFilterCount, onFilter, onSort, onClear }: Props) {
  const brands = useBrands()
  const processes = useProcesses()
  const chips = [
    filters.q && { key: 'q' as const, label: `“${filters.q}”` },
    filters.status && { key: 'status' as const, label: POD_STATUS[filters.status].label },
    filters.health && { key: 'health' as const, label: POD_HEALTH_OPTIONS.find((o) => o.value === filters.health)?.label ?? filters.health },
    filters.brand && { key: 'brand' as const, label: brands.find((b) => b.id === filters.brand)?.name ?? filters.brand },
    filters.process && { key: 'process' as const, label: processes.find((p) => p.id === filters.process)?.name ?? filters.process },
  ].filter(Boolean) as Array<{ key: keyof PodFilters; label: string }>

  return (
    <div className="space-y-3 border-b border-border p-4">
      <div className="flex flex-col gap-3 md:flex-row md:items-center">
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" aria-hidden="true" />
          <input
            type="search"
            value={filters.q}
            onChange={(e) => onFilter('q', e.target.value)}
            placeholder="Search by pod, ID, lead, member or brand…"
            aria-label="Search pods"
            className="input h-10 pr-9 pl-9 [&::-webkit-search-cancel-button]:hidden"
          />
          {filters.q && (
            <button
              type="button"
              onClick={() => onFilter('q', '')}
              className="absolute top-1/2 right-2 grid size-6 -translate-y-1/2 place-items-center rounded-md text-muted hover:bg-surface-muted hover:text-foreground"
              aria-label="Clear search"
            >
              <X className="size-3.5" />
            </button>
          )}
        </div>
        <div className="relative min-w-0 md:w-64">
          <ArrowDownUp className="pointer-events-none absolute top-1/2 left-3 z-10 size-4 -translate-y-1/2 text-muted" aria-hidden="true" />
          <Select value={sort} onChange={(e) => onSort(e.target.value as PodSortKey)} aria-label="Sort pods" className="h-10 pl-9">
            {POD_SORT_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </Select>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        <Select value={filters.status} onChange={(e) => onFilter('status', e.target.value)} aria-label="Filter by status" className="h-10">
          <option value="">All statuses</option>
          {POD_STATUSES.map((s) => (
            <option key={s} value={s}>
              {POD_STATUS[s].label}
            </option>
          ))}
        </Select>
        <Select value={filters.health} onChange={(e) => onFilter('health', e.target.value)} aria-label="Filter by health" className="h-10">
          <option value="">Any health</option>
          {POD_HEALTH_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </Select>
        <Select value={filters.brand} onChange={(e) => onFilter('brand', e.target.value)} aria-label="Filter by brand" className="h-10">
          <option value="">All brands</option>
          {brands.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </Select>
        <Select value={filters.process} onChange={(e) => onFilter('process', e.target.value)} aria-label="Filter by process" className="h-10">
          <option value="">All processes</option>
          {processes.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name} ({p.shortName})
            </option>
          ))}
        </Select>
      </div>

      {activeFilterCount > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-muted">Active filters:</span>
          {chips.map((c) => (
            <span key={c.key} className="inline-flex items-center gap-1 rounded-full border border-brand-100 bg-brand-50 py-0.5 pr-1 pl-2.5 text-xs font-medium text-brand-700">
              {c.label}
              <button type="button" onClick={() => onFilter(c.key, '')} className="grid size-4 place-items-center rounded-full hover:bg-brand-100" aria-label={`Remove filter ${c.label}`}>
                <X className="size-3" />
              </button>
            </span>
          ))}
          <button type="button" onClick={onClear} className="text-xs font-semibold text-brand-600 hover:underline">
            Clear all
          </button>
        </div>
      )}
    </div>
  )
}
