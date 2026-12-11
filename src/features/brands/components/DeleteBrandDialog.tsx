import { CirclePause, LoaderCircle, Trash2, TriangleExclamationPoint } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Modal } from '@/components/ui/Modal'
import { useToast } from '@/components/ui/toast-context'
import { useEmployees } from '@/hooks/useEmployees'
import { processesFor } from '@/lib/assignments'
import { assignmentService } from '@/services/assignmentService'
import type { Brand } from '@/types/domain'
import { BrandLogo } from './BrandLogo'

interface Props {
  brand: Brand | null
  onClose: () => void
  onDeleted?: (brand: Brand) => void
}

export function DeleteBrandDialog({ brand, onClose, onDeleted }: Props) {
  if (!brand) return null
  return <DeleteBrandContent key={brand.id} brand={brand} onClose={onClose} onDeleted={onDeleted} />
}

function DeleteBrandContent({ brand, onClose, onDeleted }: Props & { brand: Brand }) {
  const toast = useToast()
  const employees = useEmployees()
  const [acknowledged, setAcknowledged] = useState(false)
  const [busy, setBusy] = useState<'delete' | 'pause' | null>(null)

  const impact = useMemo(() => {
    const staff = employees.filter((e) => processesFor(e, brand.id).length > 0)
    const assignments = staff.reduce((n, e) => n + processesFor(e, brand.id).length, 0)
    const onlyBrand = staff.filter((e) => e.assignments.length === 1)
    return { staff, assignments, onlyBrand }
  }, [employees, brand.id])
  const hasImpact = impact.staff.length > 0

  const remove = async () => {
    setBusy('delete')
    try {
      await assignmentService.deleteBrand(brand.id)
      toast({ title: 'Brand deleted', description: `${brand.name} and its ${impact.assignments} assignment${impact.assignments === 1 ? '' : 's'} were removed.`, tone: 'success' })
      onDeleted?.(brand)
      onClose()
    } finally {
      setBusy(null)
    }
  }

  const pause = async () => {
    setBusy('pause')
    try {
      await assignmentService.updateBrand(brand.id, { ...brand, status: 'paused' })
      toast({ title: 'Brand paused', description: `${brand.name} no longer requires coverage; assignments were kept.`, tone: 'success' })
      onClose()
    } finally {
      setBusy(null)
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={`Delete ${brand.name}?`}
      description="This permanently removes the brand, its operating rules and every employee assignment to it."
      icon={
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-danger/10 text-danger">
          <Trash2 className="size-5" />
        </span>
      }
      footer={
        <>
          <button type="button" className="btn btn-secondary" onClick={onClose} disabled={!!busy}>
            Cancel
          </button>
          {brand.status !== 'paused' && hasImpact && (
            <button type="button" className="btn btn-secondary" onClick={() => void pause()} disabled={!!busy}>
              {busy === 'pause' ? <LoaderCircle className="size-4 animate-spin" /> : <CirclePause className="size-4" />} Pause instead
            </button>
          )}
          <button type="button" className="btn btn-danger" onClick={() => void remove()} disabled={!!busy || (hasImpact && !acknowledged)}>
            {busy === 'delete' ? <LoaderCircle className="size-4 animate-spin" /> : <Trash2 className="size-4" />} Delete brand
          </button>
        </>
      }
    >
      <div className="flex items-center gap-3 rounded-xl border border-border bg-surface-muted/50 p-3">
        <BrandLogo brand={brand} />
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold">{brand.name}</p>
          <p className="truncate text-xs text-muted">
            {brand.id} · {brand.industry}
          </p>
        </div>
      </div>

      {hasImpact ? (
        <div className="mt-4 space-y-3">
          <div className="flex gap-2.5 rounded-xl border border-danger/20 bg-danger/5 p-3 text-sm">
            <TriangleExclamationPoint className="mt-0.5 size-4 shrink-0 text-danger" aria-hidden="true" />
            <ul className="space-y-1 text-foreground">
              <li>
                <strong>{impact.staff.length}</strong> employee{impact.staff.length === 1 ? '' : 's'} lose{impact.staff.length === 1 ? 's' : ''}{' '}
                <strong>{impact.assignments}</strong> process assignment{impact.assignments === 1 ? '' : 's'}.
              </li>
              {impact.onlyBrand.length > 0 && (
                <li>
                  <strong>{impact.onlyBrand.length}</strong> will have no brand left: {impact.onlyBrand.map((e) => e.name).join(', ')}.
                </li>
              )}
              <li>Coverage history and operating rules for this brand cannot be recovered.</li>
            </ul>
          </div>
          <label className="flex cursor-pointer items-start gap-2.5 text-sm">
            <input type="checkbox" className="mt-0.5 size-4 accent-danger" checked={acknowledged} onChange={(e) => setAcknowledged(e.target.checked)} />
            I understand the impact and want to delete this brand.
          </label>
          {brand.status !== 'paused' && <p className="text-xs text-muted">Tip: pausing keeps assignments and stops coverage tracking — you can resume later.</p>}
        </div>
      ) : (
        <p className="mt-4 text-sm text-muted">No employees are assigned to this brand, so no assignments will be affected.</p>
      )}
    </Modal>
  )
}
