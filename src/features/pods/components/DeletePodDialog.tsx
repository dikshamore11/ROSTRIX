import { LoaderCircle, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Field } from '@/components/ui/Field'
import { Modal } from '@/components/ui/Modal'
import { Select } from '@/components/ui/Select'
import { useToast } from '@/components/ui/toast-context'
import { useBrands } from '@/hooks/useBrands'
import { useEmployees } from '@/hooks/useEmployees'
import { usePods } from '@/hooks/usePods'
import { PodAssignmentError, podAssignmentService, podBrands, podLead, podMembers } from '@/services/podAssignmentService'
import type { Pod } from '@/types/domain'
import { PodTile } from './PodTile'

interface Props {
  pod: Pod | null
  onClose: () => void
  onDeleted?: (pod: Pod) => void
}

export function DeletePodDialog({ pod, onClose, onDeleted }: Props) {
  if (!pod) return null
  return <Content key={pod.id} pod={pod} onClose={onClose} onDeleted={onDeleted} />
}

function Content({ pod, onClose, onDeleted }: Props & { pod: Pod }) {
  const toast = useToast()
  const employees = useEmployees()
  const brands = useBrands()
  const targets = usePods().filter((p) => p.id !== pod.id && p.status === 'active')
  const members = podMembers(pod.id, employees)
  const ownBrands = podBrands(pod.id, brands)
  const lead = podLead(pod, employees)
  const needsTarget = members.length > 0 || ownBrands.length > 0
  const [target, setTarget] = useState(targets[0]?.id ?? '')
  const [ack, setAck] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const targetPod = targets.find((p) => p.id === target)

  const remove = async () => {
    setBusy(true)
    try {
      await podAssignmentService.deletePod(pod.id, needsTarget ? target : null)
      toast({ title: 'Pod deleted', description: needsTarget ? `Members and brands moved to Pod ${targetPod?.name}.` : `Pod ${pod.name} was removed.`, tone: 'success' })
      onDeleted?.(pod)
      onClose()
    } catch (err) {
      setError(err instanceof PodAssignmentError ? err.message : 'Could not delete the pod.')
    } finally {
      setBusy(false)
    }
  }

  const blocked = needsTarget && targets.length === 0

  return (
    <Modal
      open
      onClose={onClose}
      title={`Delete Pod ${pod.name}?`}
      description="Employees and brands always belong to a pod, so they are moved to the pod you choose before this one is deleted."
      icon={
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-danger/10 text-danger">
          <Trash2 className="size-5" />
        </span>
      }
      footer={
        <>
          {error && (
            <p className="mr-auto self-center text-xs font-medium text-danger" role="alert">
              {error}
            </p>
          )}
          <button type="button" className="btn btn-secondary" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button type="button" className="btn btn-danger" onClick={() => void remove()} disabled={busy || blocked || (needsTarget && (!target || !ack))}>
            {busy ? <LoaderCircle className="size-4 animate-spin" /> : <Trash2 className="size-4" />} Delete pod
          </button>
        </>
      }
    >
      <div className="flex items-center gap-3 rounded-xl border border-border bg-surface-muted/50 p-3">
        <PodTile pod={pod} />
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold">Pod {pod.name}</p>
          <p className="truncate text-xs text-muted">
            {pod.code} · {members.length} member{members.length === 1 ? '' : 's'} · {ownBrands.length} brand{ownBrands.length === 1 ? '' : 's'}
          </p>
        </div>
      </div>
      {blocked ? (
        <p className="mt-4 rounded-xl border border-danger/20 bg-danger/5 p-3 text-sm">There is no other active pod to receive its members and brands. Create or activate another pod first.</p>
      ) : needsTarget ? (
        <div className="mt-4 space-y-3">
          <Field label="Move members and brands to" htmlFor="delete-pod-target" required>
            <Select id="delete-pod-target" value={target} onChange={(e) => setTarget(e.target.value)}>
              {targets.map((p) => (
                <option key={p.id} value={p.id}>
                  Pod {p.name} ({p.code})
                </option>
              ))}
            </Select>
          </Field>
          <ul className="list-disc space-y-1 rounded-xl border border-danger/20 bg-danger/5 py-3 pr-3 pl-8 text-sm">
            {members.length > 0 && (
              <li>
                {members.length} member{members.length === 1 ? '' : 's'} move to Pod {targetPod?.name} and report to its lead.
              </li>
            )}
            {lead && <li>{lead.name} stops being a pod lead and becomes a Senior Associate.</li>}
            {ownBrands.length > 0 && (
              <li>
                {ownBrands.map((b) => b.name).join(', ')} move{ownBrands.length === 1 ? 's' : ''} to Pod {targetPod?.name}.
              </li>
            )}
            <li>Brand assignments are kept. The pod’s activity history is deleted.</li>
          </ul>
          <label className="flex cursor-pointer items-start gap-2.5 text-sm">
            <input type="checkbox" className="mt-0.5 size-4 accent-danger" checked={ack} onChange={(e) => setAck(e.target.checked)} />I understand and want to delete this pod.
          </label>
        </div>
      ) : (
        <p className="mt-4 text-sm text-muted">This pod has no members or brands, so nothing else is affected.</p>
      )}
    </Modal>
  )
}
