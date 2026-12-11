import { ArrowDownUp, Search, X } from 'lucide-react'
import { Select } from '@/components/ui/Select'
import { useEmployees } from '@/hooks/useEmployees'
import { useLeaveTypes } from '@/hooks/useLeaves'
import { usePods } from '@/hooks/usePods'
import { LEAVE_STATUS, LEAVE_STATUSES } from '@/lib/leaves'
import { LEAVE_PERIOD_OPTIONS, LEAVE_SORT_OPTIONS, type LeaveFilters, type LeaveSortKey } from '../model'

interface Props {
  filters: LeaveFilters
  sort: LeaveSortKey
  activeFilterCount: number
  onFilter: (key: keyof LeaveFilters, value: string) => void
  onSort: (value: LeaveSortKey) => void
  onClear: () => void
}

export function LeaveToolbar({ filters, sort, activeFilterCount, onFilter, onSort, onClear }: Props) {
  const types = useLeaveTypes()
  const pods = usePods()
  const employees = useEmployees()
  const customSort = !LEAVE_SORT_OPTIONS.some((o) => o.value === sort)

  const chips = [
    filters.q && { key: 'q' as const, label: `“${filters.q}”` },
    filters.status && { key: 'status' as const, label: LEAVE_STATUS[filters.status].label },
    filters.type && { key: 'type' as const, label: types.find((t) => t.id === filters.type)?.name ?? filters.type },
    filters.pod && { key: 'pod' as const, label: `Pod ${pods.find((p) => p.id === filters.pod)?.name ?? filters.pod}` },
    filters.employee && { key: 'employee' as const, label: employees.find((e) => e.id === filters.employee)?.name ?? filters.employee },
    filters.period && { key: 'period' as const, label: LEAVE_PERIOD_OPTIONS.find((o) => o.value === filters.period)?.label ?? filters.period },
  ].filter(Boolean) as Array<{ key: keyof LeaveFilters; label: string }>

  return (
    <div className="space-y-3 border-b border-border p-4">
      <div className="flex flex-col gap-3 md:flex-row md:items-center">
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" aria-hidden="true" />
          <input
            type="search"
            value={filters.q}
            onChange={(e) => onFilter('q', e.target.value)}
            placeholder="Search by request ID, employee, pod, type or reason…"
            aria-label="Search leave requests"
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
          <Select value={sort} onChange={(e) => onSort(e.target.value as LeaveSortKey)} aria-label="Sort leave requests" className="h-10 pl-9">
            {customSort && <option value={sort}>Custom column sort</option>}
            {LEAVE_SORT_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </Select>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2 lg:grid-cols-5">
        <Select value={filters.status} onChange={(e) => onFilter('status', e.target.value)} aria-label="Filter by approval status" className="h-10">
          <option value="">All statuses</option>
          {LEAVE_STATUSES.map((s) => (
            <option key={s} value={s}>
              {LEAVE_STATUS[s].label}
            </option>
          ))}
        </Select>
        <Select value={filters.type} onChange={(e) => onFilter('type', e.target.value)} aria-label="Filter by leave type" className="h-10">
          <option value="">All leave types</option>
          {types.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
              {t.active ? '' : ' (inactive)'}
            </option>
          ))}
        </Select>
        <Select value={filters.pod} onChange={(e) => onFilter('pod', e.target.value)} aria-label="Filter by pod" className="h-10">
          <option value="">All pods</option>
          {pods.map((p) => (
            <option key={p.id} value={p.id}>
              Pod {p.name}
            </option>
          ))}
        </Select>
        <Select value={filters.employee} onChange={(e) => onFilter('employee', e.target.value)} aria-label="Filter by employee" className="h-10">
          <option value="">All employees</option>
          {[...employees]
            .sort((a, b) => a.name.localeCompare(b.name))
            .map((e) => (
              <option key={e.id} value={e.id}>
                {e.name}
              </option>
            ))}
        </Select>
        <Select
          value={filters.period}
          onChange={(e) => onFilter('period', e.target.value)}
          aria-label="Filter by period"
          className="col-span-2 h-10 lg:col-span-1"
          wrapperClassName="col-span-2 lg:col-span-1"
        >
          <option value="">Any dates</option>
          {LEAVE_PERIOD_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </Select>
      </div>

      {activeFilterCount > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-muted">Active filters:</span>
          {chips.map((c) => (
            <span
              key={c.key}
              className="inline-flex items-center gap-1 rounded-full border border-brand-100 bg-brand-50 py-0.5 pr-1 pl-2.5 text-xs font-medium text-brand-700"
            >
              {c.label}
              <button
                type="button"
                onClick={() => onFilter(c.key, '')}
                className="grid size-4 place-items-center rounded-full hover:bg-brand-100"
                aria-label={`Remove filter ${c.label}`}
              >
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
