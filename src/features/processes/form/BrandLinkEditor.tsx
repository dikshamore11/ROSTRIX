import { Minus, Plus, Trash2, X } from 'lucide-react'
import { useState } from 'react'
import { Avatar } from '@/components/ui/Avatar'
import { Select } from '@/components/ui/Select'
import { BrandLogo } from '@/features/brands/components/BrandLogo'
import { useBrands } from '@/hooks/useBrands'
import { useEmployees } from '@/hooks/useEmployees'
import { BRAND_STATUS, describeSchedule, matchPreset, OPERATING_PRESETS, type OperatingPresetId } from '@/lib/brands'
import { MAX_PROCESS_STAFF } from '@/lib/processes'
import { findPod } from '@/services/catalogService'
import type { OperatingSchedule } from '@/types/domain'
import { cn } from '@/utils/cn'
import type { LinkValues } from './processForm'

interface Props {
  /** Undefined while creating (nobody is trained on a new process yet). */
  processId?: string
  value: LinkValues[]
  onChange: (next: LinkValues[]) => void
  defaultMinStaff: number
  invalid?: boolean
}

type CalendarChoice = 'inherit' | OperatingPresetId | 'custom'

const choiceOf = (schedule: OperatingSchedule | null): CalendarChoice => (schedule ? (matchPreset(schedule)?.id ?? 'custom') : 'inherit')

/**
 * Brands running the process: per-brand minimum staff, calendar and the
 * employees handling it there. Uses existing brand and employee records.
 */
export function BrandLinkEditor({ processId, value, onChange, defaultMinStaff, invalid }: Props) {
  const brands = useBrands()
  const employees = useEmployees()
  const [adding, setAdding] = useState('')
  const available = brands.filter((b) => !value.some((l) => l.brandId === b.id))

  const patch = (brandId: string, change: Partial<LinkValues>) => onChange(value.map((l) => (l.brandId === brandId ? { ...l, ...change } : l)))

  const setCalendar = (link: LinkValues, choice: CalendarChoice) => {
    if (choice === 'inherit') return patch(link.brandId, { schedule: null })
    if (choice === 'custom') return
    const preset = OPERATING_PRESETS.find((p) => p.id === choice)!.schedule
    patch(link.brandId, { schedule: { days: [...preset.days], holidayPolicy: preset.holidayPolicy } })
  }

  return (
    <div className="space-y-3">
      {value.length === 0 && (
        <p className="rounded-xl border border-dashed border-border px-4 py-5 text-center text-sm text-muted">
          Not assigned to any brand yet. Add brands below, or later from the process page.
        </p>
      )}

      {value.map((link) => {
        const brand = brands.find((b) => b.id === link.brandId)
        if (!brand) return null
        const chosen = employees.filter((e) => link.employeeIds.includes(e.id))
        const candidates = employees
          .filter((e) => e.status !== 'inactive' && !link.employeeIds.includes(e.id))
          .sort(
            (a, b) =>
              Number(b.podId === brand.podId) - Number(a.podId === brand.podId) ||
              Number(!!processId && b.processIds.includes(processId)) - Number(!!processId && a.processIds.includes(processId)) ||
              a.name.localeCompare(b.name),
          )
        const choice = choiceOf(link.schedule)
        const short = chosen.filter((e) => e.status !== 'inactive').length < link.minStaff
        return (
          <div key={link.brandId} className="rounded-xl border border-border p-3.5">
            <div className="flex items-center gap-3">
              <BrandLogo brand={brand} size="sm" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold">{brand.name}</p>
                <p className="truncate text-xs text-muted">
                  {brand.id} · Pod {findPod(brand.podId)?.name}
                  {brand.status !== 'active' && ` · ${BRAND_STATUS[brand.status].label}`}
                </p>
              </div>
              <button
                type="button"
                className="btn btn-ghost size-8 px-0 text-muted hover:text-danger"
                onClick={() => onChange(value.filter((l) => l.brandId !== link.brandId))}
                aria-label={`Remove ${brand.name}`}
                title="Stop running this process for the brand"
              >
                <Trash2 className="size-4" />
              </button>
            </div>

            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <p className="mb-1 text-xs font-medium text-muted">Minimum staff per operating day</p>
                <div className="flex items-center gap-1" aria-label={`Minimum staff for ${brand.name}`}>
                  <button type="button" className="btn btn-secondary size-8 px-0" onClick={() => patch(link.brandId, { minStaff: Math.max(1, link.minStaff - 1) })} disabled={link.minStaff <= 1} aria-label="Decrease minimum staff">
                    <Minus className="size-3.5" />
                  </button>
                  <span className="w-8 text-center text-sm font-semibold tabular-nums">{link.minStaff}</span>
                  <button type="button" className="btn btn-secondary size-8 px-0" onClick={() => patch(link.brandId, { minStaff: Math.min(MAX_PROCESS_STAFF, link.minStaff + 1) })} disabled={link.minStaff >= MAX_PROCESS_STAFF} aria-label="Increase minimum staff">
                    <Plus className="size-3.5" />
                  </button>
                </div>
              </div>
              <div>
                <p className="mb-1 text-xs font-medium text-muted">Operating calendar for {brand.name}</p>
                <Select value={choice} onChange={(e) => setCalendar(link, e.target.value as CalendarChoice)} aria-label={`Operating calendar for ${brand.name}`} className="h-8 py-0 text-sm">
                  <option value="inherit">Inherit brand · {describeSchedule(brand.schedule)}</option>
                  {OPERATING_PRESETS.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.label}
                    </option>
                  ))}
                  {choice === 'custom' && link.schedule && <option value="custom">Custom · {describeSchedule(link.schedule)}</option>}
                </Select>
              </div>
            </div>

            <div className="mt-3">
              <p className="mb-1.5 flex items-center justify-between text-xs font-medium text-muted">
                <span>Employees on {brand.name}</span>
                <span className={cn(short ? 'text-warning' : 'text-success')}>
                  {chosen.length} assigned · min {link.minStaff}
                </span>
              </p>
              <div className="flex flex-wrap items-center gap-1.5">
                {chosen.map((e) => (
                  <span key={e.id} className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface py-0.5 pr-1 pl-0.5 text-xs">
                    <Avatar name={e.name} size="xs" />
                    <span className="font-medium">{e.name}</span>
                    {e.status === 'inactive' && <span className="text-[10px] text-muted">inactive</span>}
                    <button
                      type="button"
                      className="grid size-5 place-items-center rounded-full text-muted hover:bg-danger/10 hover:text-danger"
                      onClick={() => patch(link.brandId, { employeeIds: link.employeeIds.filter((id) => id !== e.id) })}
                      aria-label={`Unassign ${e.name}`}
                    >
                      <X className="size-3" />
                    </button>
                  </span>
                ))}
                <Select
                  value=""
                  onChange={(ev) => ev.target.value && patch(link.brandId, { employeeIds: [...link.employeeIds, ev.target.value] })}
                  aria-label={`Add employee to ${brand.name}`}
                  className="h-7 rounded-full py-0 pr-8 pl-3 text-xs"
                  wrapperClassName="min-w-44"
                >
                  <option value="">+ Add employee…</option>
                  {candidates.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.name} · Pod {findPod(e.podId)?.name}
                      {processId && e.processIds.includes(processId) ? ' · trained' : ''}
                      {e.status === 'on_leave' ? ' · on leave' : ''}
                    </option>
                  ))}
                </Select>
              </div>
            </div>
          </div>
        )
      })}

      {available.length > 0 && (
        <Select
          aria-label="Add brand"
          value={adding}
          className={cn(invalid && 'input-invalid')}
          onChange={(e) => {
            const brandId = e.target.value
            if (!brandId) return
            onChange([...value, { brandId, minStaff: defaultMinStaff, schedule: null, employeeIds: [] }])
            setAdding('')
          }}
        >
          <option value="">+ Run this process for another brand…</option>
          {available.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name} ({b.id}) · {b.industry}
            </option>
          ))}
        </Select>
      )}
    </div>
  )
}
