import { ArrowDownUp, Search, X } from 'lucide-react'
import { Select } from '@/components/ui/Select'
import { PROCESS_CATEGORIES, PROCESS_CATEGORY, PROCESS_PRIORITIES, PROCESS_PRIORITY, PROCESS_STATUS, PROCESS_STATUSES } from '@/lib/processes'
import { COVERAGE_FILTER_OPTIONS, PROCESS_SORT_OPTIONS, type ProcessFilters, type ProcessSortKey } from '../directory'

interface Props {
  filters: ProcessFilters
  sort: ProcessSortKey
  activeFilterCount: number
  onFilter: (key: keyof ProcessFilters, value: string) => void
  onSort: (value: ProcessSortKey) => void
  onClear: () => void
}

export function ProcessToolbar({ filters, sort, activeFilterCount, onFilter, onSort, onClear }: Props) {
  const chips = [
    filters.q && { key: 'q' as const, label: `“${filters.q}”` },
    filters.category && { key: 'category' as const, label: PROCESS_CATEGORY[filters.category].label },
    filters.status && { key: 'status' as const, label: PROCESS_STATUS[filters.status].label },
    filters.priority && { key: 'priority' as const, label: `${PROCESS_PRIORITY[filters.priority].label} priority` },
    filters.coverage && { key: 'coverage' as const, label: COVERAGE_FILTER_OPTIONS.find((o) => o.value === filters.coverage)?.label ?? filters.coverage },
    filters.type && { key: 'type' as const, label: filters.type === 'custom' ? 'Custom processes' : 'Standard processes' },
  ].filter(Boolean) as Array<{ key: keyof ProcessFilters; label: string }>

  return (
    <div className="space-y-3 border-b border-border p-4">
      <div className="flex flex-col gap-3 md:flex-row md:items-center">
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" aria-hidden="true" />
          <input
            type="search"
            value={filters.q}
            onChange={(e) => onFilter('q', e.target.value)}
            placeholder="Search by process name, code or description…"
            aria-label="Search processes"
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
          <Select value={sort} onChange={(e) => onSort(e.target.value as ProcessSortKey)} aria-label="Sort processes" className="h-10 pl-9">
            {PROCESS_SORT_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </Select>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2 lg:grid-cols-5">
        <Select value={filters.category} onChange={(e) => onFilter('category', e.target.value)} aria-label="Filter by category" className="h-10">
          <option value="">All categories</option>
          {PROCESS_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {PROCESS_CATEGORY[c].label}
            </option>
          ))}
        </Select>
        <Select value={filters.status} onChange={(e) => onFilter('status', e.target.value)} aria-label="Filter by status" className="h-10">
          <option value="">All statuses</option>
          {PROCESS_STATUSES.map((s) => (
            <option key={s} value={s}>
              {PROCESS_STATUS[s].label}
            </option>
          ))}
        </Select>
        <Select value={filters.priority} onChange={(e) => onFilter('priority', e.target.value)} aria-label="Filter by priority" className="h-10">
          <option value="">All priorities</option>
          {PROCESS_PRIORITIES.map((p) => (
            <option key={p} value={p}>
              {PROCESS_PRIORITY[p].label}
            </option>
          ))}
        </Select>
        <Select value={filters.coverage} onChange={(e) => onFilter('coverage', e.target.value)} aria-label="Filter by coverage" className="h-10">
          <option value="">Any coverage</option>
          {COVERAGE_FILTER_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </Select>
        <Select value={filters.type} onChange={(e) => onFilter('type', e.target.value)} aria-label="Filter by type" className="col-span-2 h-10 lg:col-span-1">
          <option value="">Standard &amp; custom</option>
          <option value="standard">Standard only</option>
          <option value="custom">Custom only</option>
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
