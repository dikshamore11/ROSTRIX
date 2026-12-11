import { Building, Check, LoaderCircle } from 'lucide-react'
import { useState } from 'react'
import { Field } from '@/components/ui/Field'
import { Modal } from '@/components/ui/Modal'
import { Select } from '@/components/ui/Select'
import { useToast } from '@/components/ui/toast-context'
import { BrandLogo } from '@/features/brands/components/BrandLogo'
import { useBrands } from '@/hooks/useBrands'
import { usePods } from '@/hooks/usePods'
import { PodAssignmentError, podAssignmentService } from '@/services/podAssignmentService'
import type { Brand, Pod } from '@/types/domain'
import { cn } from '@/utils/cn'

/** "in": pull brands from other pods into `pod`. "out": move one brand to another pod. */
export type BrandAllocationTarget = { mode: 'in' } | { mode: 'out'; brand: Brand } | null

interface Props {
  pod: Pod
  target: BrandAllocationTarget
  onClose: () => void
}

export function BrandAllocationModal({ pod, target, onClose }: Props) {
  if (!target) return null
  return target.mode === 'in' ? <AllocateIn pod={pod} onClose={onClose} /> : <MoveOut pod={pod} brand={target.brand} onClose={onClose} />
}

const icon = (
  <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-600">
    <Building className="size-5" />
  </span>
)

function AllocateIn({ pod, onClose }: { pod: Pod; onClose: () => void }) {
  const toast = useToast()
  const brands = useBrands()
  const pods = usePods()
  const candidates = brands.filter((b) => b.podId !== pod.id)
  const [selected, setSelected] = useState<string[]>([])
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const save = async () => {
    if (selected.length === 0) return setError('Select at least one brand.')
    setSaving(true)
    try {
      await podAssignmentService.moveBrands(selected, pod.id)
      toast({ title: 'Brands allocated', description: `${selected.length} brand${selected.length > 1 ? 's' : ''} now belong to Pod ${pod.name}.`, tone: 'success' })
      onClose()
    } catch (err) {
      setError(err instanceof PodAssignmentError ? err.message : 'Could not allocate brands.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open
      size="lg"
      onClose={onClose}
      title={`Allocate brands · Pod ${pod.name}`}
      description="A brand belongs to one pod. Selected brands move here; employees already assigned to them keep their assignments."
      icon={icon}
      footer={
        <>
          {error ? (
            <p className="mr-auto self-center text-xs font-medium text-danger" role="alert">
              {error}
            </p>
          ) : (
            <p className="mr-auto self-center text-xs text-muted">{selected.length} selected</p>
          )}
          <button type="button" className="btn btn-secondary" onClick={onClose} disabled={saving}>
            Cancel
          </button>
          <button type="button" className="btn btn-primary" onClick={() => void save()} disabled={saving || selected.length === 0}>
            {saving ? <LoaderCircle className="size-4 animate-spin" /> : <Check className="size-4" />} Allocate brands
          </button>
        </>
      }
    >
      {candidates.length === 0 ? (
        <p className="text-sm text-muted">Every brand already belongs to Pod {pod.name}.</p>
      ) : (
        <ul className="grid max-h-80 grid-cols-1 gap-2 overflow-y-auto sm:grid-cols-2" aria-label="Brands">
          {candidates.map((b) => {
            const on = selected.includes(b.id)
            return (
              <li key={b.id}>
                <label className={cn('flex cursor-pointer items-center gap-3 rounded-xl border p-2.5 transition-colors', on ? 'border-brand-400 bg-brand-50' : 'border-border hover:bg-surface-muted/60')}>
                  <input
                    type="checkbox"
                    className="size-4 accent-brand-600"
                    checked={on}
                    onChange={() => {
                      setSelected((s) => (on ? s.filter((x) => x !== b.id) : [...s, b.id]))
                      setError(null)
                    }}
                  />
                  <BrandLogo brand={b} size="sm" />
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium">{b.name}</span>
                    <span className="block truncate text-xs text-muted">Currently Pod {pods.find((p) => p.id === b.podId)?.name ?? '—'}</span>
                  </span>
                </label>
              </li>
            )
          })}
        </ul>
      )}
    </Modal>
  )
}

function MoveOut({ pod, brand, onClose }: { pod: Pod; brand: Brand; onClose: () => void }) {
  const toast = useToast()
  const targets = usePods().filter((p) => p.id !== pod.id && p.status === 'active')
  const [target, setTarget] = useState(targets[0]?.id ?? '')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const save = async () => {
    setSaving(true)
    try {
      await podAssignmentService.moveBrands([brand.id], target)
      toast({ title: 'Brand moved', description: `${brand.name} now belongs to Pod ${targets.find((p) => p.id === target)?.name}.`, tone: 'success' })
      onClose()
    } catch (err) {
      setError(err instanceof PodAssignmentError ? err.message : 'Could not move the brand.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={`Move ${brand.name} to another pod?`}
      description="Brands always belong to one pod. Assigned employees keep working on it, even if they stay in this pod."
      icon={icon}
      footer={
        <>
          {error && (
            <p className="mr-auto self-center text-xs font-medium text-danger" role="alert">
              {error}
            </p>
          )}
          <button type="button" className="btn btn-secondary" onClick={onClose} disabled={saving}>
            Cancel
          </button>
          <button type="button" className="btn btn-primary" onClick={() => void save()} disabled={saving || !target}>
            {saving ? <LoaderCircle className="size-4 animate-spin" /> : <Check className="size-4" />} Move brand
          </button>
        </>
      }
    >
      {targets.length === 0 ? (
        <p className="text-sm text-muted">There is no other active pod.</p>
      ) : (
        <Field label="Move to pod" htmlFor="brand-move-target" required>
          <Select id="brand-move-target" value={target} onChange={(e) => setTarget(e.target.value)}>
            {targets.map((p) => (
              <option key={p.id} value={p.id}>
                Pod {p.name} ({p.code})
              </option>
            ))}
          </Select>
        </Field>
      )}
    </Modal>
  )
}
