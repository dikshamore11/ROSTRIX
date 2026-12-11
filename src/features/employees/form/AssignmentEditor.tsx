import { Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Select } from '@/components/ui/Select'
import { BrandLogo } from '@/features/brands/components/BrandLogo'
import { useBrands, useProcesses } from '@/hooks/useBrands'
import { BRAND_STATUS } from '@/lib/brands'
import { findPod } from '@/services/catalogService'
import type { BrandAssignment } from '@/types/domain'
import { cn } from '@/utils/cn'

interface Props {
  value: BrandAssignment[]
  onChange: (next: BrandAssignment[]) => void
  /** Trained processes, used to pre-select sensible defaults for a new brand. */
  skills: string[]
  invalid?: boolean
}

/** Edits an employee's brand → process assignments. */
export function AssignmentEditor({ value, onChange, skills, invalid }: Props) {
  const brands = useBrands()
  const processes = useProcesses()
  const [adding, setAdding] = useState('')
  const available = brands.filter((b) => !value.some((a) => a.brandId === b.id))

  const addBrand = (brandId: string) => {
    const brand = brands.find((b) => b.id === brandId)
    if (!brand) return
    const runs = brand.processes.map((r) => r.processId)
    const defaults = runs.filter((p) => skills.includes(p))
    onChange([...value, { brandId, processIds: defaults.length ? defaults : runs.length === 1 ? runs : [] }])
    setAdding('')
  }

  const toggle = (brandId: string, processId: string) =>
    onChange(
      value.map((a) =>
        a.brandId !== brandId ? a : { ...a, processIds: a.processIds.includes(processId) ? a.processIds.filter((p) => p !== processId) : [...a.processIds, processId] },
      ),
    )

  return (
    <div className="space-y-3">
      {value.length === 0 && (
        <p className="rounded-xl border border-dashed border-border px-4 py-5 text-center text-sm text-muted">
          Not assigned to any brand yet — the employee stays on the bench.
        </p>
      )}
      {value.map((a) => {
        const brand = brands.find((b) => b.id === a.brandId)
        if (!brand) return null
        const empty = a.processIds.length === 0
        return (
          <div key={a.brandId} className={cn('rounded-xl border p-3.5', empty && invalid ? 'border-danger/50 bg-danger/5' : 'border-border')}>
            <div className="flex items-center gap-3">
              <BrandLogo brand={brand} size="sm" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold">{brand.name}</p>
                <p className="truncate text-xs text-muted">
                  {brand.id} · Pod {findPod(brand.podId)?.name} {brand.status !== 'active' && `· ${BRAND_STATUS[brand.status].label}`}
                </p>
              </div>
              <button
                type="button"
                className="btn btn-ghost size-8 px-0 text-muted hover:text-danger"
                onClick={() => onChange(value.filter((x) => x.brandId !== a.brandId))}
                aria-label={`Remove ${brand.name}`}
              >
                <Trash2 className="size-4" />
              </button>
            </div>
            <div role="group" aria-label={`${brand.name} processes`} className="mt-3 flex flex-wrap gap-1.5">
              {brand.processes.map((r) => {
                const process = processes.find((p) => p.id === r.processId)
                const on = a.processIds.includes(r.processId)
                return (
                  <button
                    key={r.processId}
                    type="button"
                    role="checkbox"
                    aria-checked={on}
                    onClick={() => toggle(a.brandId, r.processId)}
                    className={cn('chip border', on ? 'chip-active border-brand-600' : 'border-border')}
                    title={process?.name}
                  >
                    {process?.shortName ?? r.processId}
                    <span className="hidden sm:inline">· {process?.name}</span>
                  </button>
                )
              })}
            </div>
            {empty && <p className="mt-2 text-xs font-medium text-danger">Choose at least one process for {brand.name}.</p>}
          </div>
        )
      })}

      {available.length > 0 && (
        <div className="flex items-center gap-2">
          <Select
            aria-label="Add brand assignment"
            value={adding}
            onChange={(e) => addBrand(e.target.value)}
            wrapperClassName="flex-1"
          >
            <option value="">+ Assign to a brand…</option>
            {available.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name} ({b.id}) · {b.processes.map((r) => processes.find((p) => p.id === r.processId)?.shortName).join(', ')}
              </option>
            ))}
          </Select>
          <Plus className="hidden size-4 text-muted sm:block" aria-hidden="true" />
        </div>
      )}
    </div>
  )
}
