import { ArrowDownUp, LayoutGrid, Rows3, Search, X } from 'lucide-react'
import { Select } from '@/components/ui/Select'
import { useProcesses } from '@/hooks/useBrands'
import { BRAND_STATUS, BRAND_STATUSES, INDUSTRIES } from '@/lib/brands'
import { findPod, findProcess, getPods } from '@/services/catalogService'
import { cn } from '@/utils/cn'
import { BRAND_SORT_OPTIONS, type BrandFilters, type BrandSortKey, type BrandViewMode } from '../directory'

interface Props {
  filters: BrandFilters
  sort: BrandSortKey
  view: BrandViewMode
  activeFilterCount: number
  onFilter: (key: keyof BrandFilters, value: string) => void
  onSort: (value: BrandSortKey) => void
  onView: (value: BrandViewMode) => void
  onClear: () => void
}

export function BrandToolbar({ filters, sort, view, activeFilterCount, onFilter, onSort, onView, onClear }: Props) {
  const processes = useProcesses()
  const chips = [
    filters.q && { key: 'q' as const, label: `“${filters.q}”` },
    filters.industry && { key: 'industry' as const, label: filters.industry },
    filters.status && { key: 'status' as const, label: BRAND_STATUS[filters.status].label },
    filters.pod && { key: 'pod' as const, label: `Pod ${findPod(filters.pod)?.name ?? filters.pod}` },
    filters.process && { key: 'process' as const, label: findProcess(filters.process)?.name ?? filters.process },
    filters.attention && { key: 'attention' as const, label: 'Needs attention' },
  ].filter(Boolean) as Array<{ key: keyof BrandFilters; label: string }>

  return (
    <div className="space-y-3 border-b border-border p-4">
      <div className="flex flex-col gap-3 md:flex-row md:items-center">
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" aria-hidden="true" />
          <input
            type="search"
            value={filters.q}
            onChange={(e) => onFilter('q', e.target.value)}
            placeholder="Search by brand name, ID or industry…"
            aria-label="Search brands"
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
        <div className="flex items-center gap-2">
          <div className="relative min-w-0 flex-1 md:w-60 md:flex-none">
            <ArrowDownUp className="pointer-events-none absolute top-1/2 left-3 z-10 size-4 -translate-y-1/2 text-muted" aria-hidden="true" />
            <Select value={sort} onChange={(e) => onSort(e.target.value as BrandSortKey)} aria-label="Sort brands" className="h-10 pl-9">
              {BRAND_SORT_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </Select>
          </div>
          <div role="group" aria-label="View mode" className="flex shrink-0 rounded-control border border-border bg-surface-muted p-0.5">
            {(
              [
                { id: 'table', icon: Rows3, label: 'Table view' },
                { id: 'grid', icon: LayoutGrid, label: 'Grid view' },
              ] as const
            ).map(({ id, icon: Icon, label }) => (
              <button
                key={id}
                type="button"
                onClick={() => onView(id)}
                aria-pressed={view === id}
                aria-label={label}
                title={label}
                className={cn('grid size-9 place-items-center rounded-lg transition-all', view === id ? 'bg-surface text-brand-600 shadow-card' : 'text-muted hover:text-foreground')}
              >
                <Icon className="size-4" />
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        <Select value={filters.industry} onChange={(e) => onFilter('industry', e.target.value)} aria-label="Filter by industry" className="h-10">
          <option value="">All industries</option>
          {INDUSTRIES.map((i) => (
            <option key={i} value={i}>
              {i}
            </option>
          ))}
        </Select>
        <Select value={filters.status} onChange={(e) => onFilter('status', e.target.value)} aria-label="Filter by status" className="h-10">
          <option value="">All statuses</option>
          {BRAND_STATUSES.map((s) => (
            <option key={s} value={s}>
              {BRAND_STATUS[s].label}
            </option>
          ))}
        </Select>
        <Select value={filters.pod} onChange={(e) => onFilter('pod', e.target.value)} aria-label="Filter by pod" className="h-10">
          <option value="">All pods</option>
          {getPods().map((p) => (
            <option key={p.id} value={p.id}>
              Pod {p.name}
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
