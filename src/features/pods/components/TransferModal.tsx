import { ArrowRightLeft, Check, LoaderCircle } from 'lucide-react'
import { useState } from 'react'
import { Field } from '@/components/ui/Field'
import { Modal } from '@/components/ui/Modal'
import { Select } from '@/components/ui/Select'
import { useToast } from '@/components/ui/toast-context'
import { useBrands } from '@/hooks/useBrands'
import { useEmployees } from '@/hooks/useEmployees'
import { usePods } from '@/hooks/usePods'
import { PodAssignmentError, podAssignmentService, transferBlocker } from '@/services/podAssignmentService'
import type { Employee } from '@/types/domain'

interface Props {
  /** Employee being moved, or null when closed. */
  employee: Employee | null
  /** "remove" phrases the dialog as removing from the current pod. */
  mode?: 'transfer' | 'remove'
  onClose: () => void
}

/** Moves one employee to another pod; optionally releases brand assignments outside it. */
export function TransferModal({ employee, mode = 'transfer', onClose }: Props) {
  if (!employee) return null
  return <Content key={employee.id} employee={employee} mode={mode} onClose={onClose} />
}

function Content({ employee: initial, mode, onClose }: { employee: Employee; mode: 'transfer' | 'remove'; onClose: () => void }) {
  const toast = useToast()
  const pods = usePods()
  const brands = useBrands()
  const employee = useEmployees().find((e) => e.id === initial.id) ?? initial
  const from = pods.find((p) => p.id === employee.podId)
  const targets = pods.filter((p) => p.id !== employee.podId && p.status === 'active')
  const [target, setTarget] = useState(targets[0]?.id ?? '')
  const [release, setRelease] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const blocker = transferBlocker(employee, target)
  const outside = employee.assignments.filter((a) => brands.find((b) => b.id === a.brandId)?.podId !== target)
  const to = pods.find((p) => p.id === target)

  const save = async () => {
    if (!target) return setError('Choose a pod.')
    setSaving(true)
    try {
      await podAssignmentService.transfer([employee.id], target, { releaseBrands: release })
      toast({ title: mode === 'remove' ? 'Removed from pod' : 'Employee transferred', description: `${employee.name} moved from Pod ${from?.name} to Pod ${to?.name}.`, tone: 'success' })
      onClose()
    } catch (err) {
      setError(err instanceof PodAssignmentError ? err.message : 'Could not transfer the employee.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={mode === 'remove' ? `Remove ${employee.name} from Pod ${from?.name}?` : `Transfer ${employee.name}`}
      description={
        mode === 'remove'
          ? 'Every employee belongs to one primary pod, so choose where they move to.'
          : `Moves ${employee.name.split(' ')[0]} from Pod ${from?.name ?? '—'} to another pod. They will report to that pod's lead.`
      }
      icon={
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-600">
          <ArrowRightLeft className="size-5" />
        </span>
      }
      footer={
        <>
          {(error || blocker) && (
            <p className="mr-auto self-center text-xs font-medium text-danger" role="alert">
              {error ?? blocker}
            </p>
          )}
          <button type="button" className="btn btn-secondary" onClick={onClose} disabled={saving}>
            Cancel
          </button>
          <button type="button" className="btn btn-primary" onClick={() => void save()} disabled={saving || !target || !!blocker}>
            {saving ? <LoaderCircle className="size-4 animate-spin" /> : <Check className="size-4" />} {mode === 'remove' ? 'Remove & move' : 'Transfer'}
          </button>
        </>
      }
    >
      {targets.length === 0 ? (
        <p className="text-sm text-muted">There is no other active pod to move to. Create or activate a pod first.</p>
      ) : (
        <div className="space-y-4">
          <Field label="Move to pod" htmlFor="transfer-target" required>
            <Select id="transfer-target" value={target} onChange={(e) => setTarget(e.target.value)}>
              {targets.map((p) => (
                <option key={p.id} value={p.id}>
                  Pod {p.name} ({p.code})
                </option>
              ))}
            </Select>
          </Field>
          {employee.assignments.length > 0 && (
            <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-border p-3 text-sm">
              <input type="checkbox" className="mt-0.5 size-4 accent-brand-600" checked={release} onChange={(e) => setRelease(e.target.checked)} disabled={outside.length === 0} />
              <span>
                <span className="block font-medium">Release brand assignments outside Pod {to?.name}</span>
                <span className="block text-xs text-muted">
                  {outside.length === 0
                    ? 'All of their brand assignments are already on this pod’s brands.'
                    : `${outside.length} brand assignment${outside.length === 1 ? '' : 's'} (${outside.map((a) => brands.find((b) => b.id === a.brandId)?.name).join(', ')}) would be removed. Leave unticked to keep them working cross-pod.`}
                </span>
              </span>
            </label>
          )}
        </div>
      )}
    </Modal>
  )
}
