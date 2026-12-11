import { CalendarRange, RotateCcw } from 'lucide-react'
import { FilterChips } from '@/components/ui/FilterChips'
import { Select } from '@/components/ui/Select'
import { useBrands, useProcesses } from '@/hooks/useBrands'
import { usePods } from '@/hooks/usePods'
import { RANGE_PRESETS } from '@/services/analyticsService'
import { formatDateRange } from '@/utils/date'
import type { useAnalyticsFilters } from '../hooks/useAnalyticsFilters'

type FilterState = ReturnType<typeof useAnalyticsFilters>

export function AnalyticsFilterBar({ state }: { state: FilterState }) {
  const { filters, preset, customFrom, customTo, customError, update, setPreset, reset, active } = state
  const pods = usePods()
  const brands = useBrands()
  const processes = useProcesses()

  // Narrow the brand / process pickers to what the other filters allow.
  const brandOptions = brands.filter((b) => !filters.podId || b.podId === filters.podId)
  const brand = brands.find((b) => b.id === filters.brandId)
  const processOptions = processes.filter((p) => !brand || brand.processes.some((r) => r.processId === p.id))

  return (
    <div className="card flex flex-col gap-4 p-4 print:hidden">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-3">
          <FilterChips label="Date range" options={RANGE_PRESETS} value={preset} onChange={setPreset} />
          <span className="flex items-center gap-1.5 text-xs text-muted">
            <CalendarRange className="size-3.5" aria-hidden="true" />
            {formatDateRange(filters.from, filters.to)}
          </span>
        </div>
        {active && (
          <button type="button" className="btn btn-ghost h-9 self-start text-xs lg:self-auto" onClick={reset}>
            <RotateCcw className="size-3.5" />
            Reset filters
          </button>
        )}
      </div>

      {preset === 'custom' && (
        <div className="grid gap-3 sm:grid-cols-2 lg:max-w-lg">
          <label className="text-xs font-medium text-muted">
            From
            <input
              type="date"
              className={`input mt-1 ${customError ? 'input-invalid' : ''}`}
              value={customFrom}
              max={customTo || undefined}
              onChange={(e) => update({ from: e.target.value })}
              aria-invalid={Boolean(customError) || undefined}
            />
          </label>
          <label className="text-xs font-medium text-muted">
            To
            <input
              type="date"
              className={`input mt-1 ${customError ? 'input-invalid' : ''}`}
              value={customTo}
              min={customFrom || undefined}
              onChange={(e) => update({ to: e.target.value })}
              aria-invalid={Boolean(customError) || undefined}
            />
          </label>
          {customError && (
            <p role="alert" className="text-xs font-medium text-danger sm:col-span-2">
              {customError} Showing the last 30 days until it is fixed.
            </p>
          )}
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-3">
        <Select aria-label="Pod" value={filters.podId} onChange={(e) => update({ pod: e.target.value, brand: '', process: '' })}>
          <option value="">All pods</option>
          {pods.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </Select>
        <Select aria-label="Brand" value={filters.brandId} onChange={(e) => update({ brand: e.target.value, process: '' })}>
          <option value="">All brands</option>
          {brandOptions.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </Select>
        <Select aria-label="Process" value={filters.processId} onChange={(e) => update({ process: e.target.value })}>
          <option value="">All processes</option>
          {processOptions.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </Select>
      </div>
    </div>
  )
}
