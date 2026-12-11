import { Search, X } from 'lucide-react'
import { Select } from '@/components/ui/Select'
import type { Brand, Employee, Pod, Process } from '@/types/domain'
import { formatShortDate } from '@/utils/date'
import { ROSTER_STATUS_OPTIONS, type DayInfo, type RosterFilters } from '../model'

interface Props {
  filters: RosterFilters
  days: DayInfo[]
  pods: Pod[]
  brands: Brand[]
  processes: Process[]
  employees: Employee[]
  activeFilterCount: number
  resultCount: number
  onFilter: (key: keyof RosterFilters, value: string) => void
  onClear: () => void
}

/** Search + employee / pod / brand / process / date / status filters (URL-backed). */
export function RosterToolbar({ filters, days, pods, brands, processes, employees, activeFilterCount, resultCount, onFilter, onClear }: Props) {
  const employeeMatch = employees.find((e) => e.id === filters.q)
  const chips = [
    filters.q && { key: 'q' as const, label: employeeMatch ? employeeMatch.name : `“${filters.q}”` },
    filters.pod && { key: 'pod' as const, label: `Pod ${pods.find((p) => p.id === filters.pod)?.name ?? filters.pod}` },
    filters.brand && { key: 'brand' as const, label: brands.find((b) => b.id === filters.brand)?.name ?? filters.brand },
    filters.process && { key: 'process' as const, label: processes.find((p) => p.id === filters.process)?.name ?? filters.process },
    filters.date && { key: 'date' as const, label: formatShortDate(filters.date) },
    filters.status && { key: 'status' as const, label: ROSTER_STATUS_OPTIONS.find((o) => o.value === filters.status)?.label ?? filters.status },
  ].filter(Boolean) as Array<{ key: keyof RosterFilters; label: string }>

  return (
    <div className="space-y-3 border-b border-border p-4 print:hidden">
      <div className="grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-[minmax(0,1.6fr)_repeat(5,minmax(0,1fr))]">
        <div className="relative col-span-2 md:col-span-3 xl:col-span-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" aria-hidden="true" />
          <input
            type="search"
            value={filters.q}
            onChange={(e) => onFilter('q', e.target.value)}
            placeholder="Search employee name, ID, pod or brand…"
            aria-label="Search employees"
            list="roster-employee-options"
            className="input h-11 pr-9 pl-9 sm:h-10 [&::-webkit-search-cancel-button]:hidden"
          />
          <datalist id="roster-employee-options">
            {employees.map((e) => (
              <option key={e.id} value={e.id}>
                {e.name}
              </option>
            ))}
          </datalist>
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
        <Select value={filters.pod} onChange={(e) => onFilter('pod', e.target.value)} aria-label="Filter by pod" className="h-11 sm:h-10">
          <option value="">All pods</option>
          {pods.map((p) => (
            <option key={p.id} value={p.id}>
              Pod {p.name}
            </option>
          ))}
        </Select>
        <Select value={filters.brand} onChange={(e) => onFilter('brand', e.target.value)} aria-label="Filter by brand" className="h-11 sm:h-10">
          <option value="">All brands</option>
          {brands.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </Select>
        <Select value={filters.process} onChange={(e) => onFilter('process', e.target.value)} aria-label="Filter by process" className="h-11 sm:h-10">
          <option value="">All processes</option>
          {processes.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </Select>
        <Select value={filters.date} onChange={(e) => onFilter('date', e.target.value)} aria-label="Filter by date" className="h-11 sm:h-10">
          <option value="">Whole month</option>
          {days.map((d) => (
            <option key={d.iso} value={d.iso}>
              {d.weekday} {d.day}
              {d.holiday ? ` · ${d.holiday}` : ''}
            </option>
          ))}
        </Select>
        <Select value={filters.status} onChange={(e) => onFilter('status', e.target.value)} aria-label="Filter by assignment status" className="h-11 sm:h-10">
          <option value="">Any status</option>
          {ROSTER_STATUS_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </Select>
      </div>

      {activeFilterCount > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-muted">
            {resultCount} employee{resultCount === 1 ? '' : 's'} match:
          </span>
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
