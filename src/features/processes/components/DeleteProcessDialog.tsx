import { CirclePause, LoaderCircle, Trash2, TriangleExclamationPoint } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Modal } from '@/components/ui/Modal'
import { useToast } from '@/components/ui/toast-context'
import { useBrands } from '@/hooks/useBrands'
import { useEmployees } from '@/hooks/useEmployees'
import { AssignmentError, assignmentService } from '@/services/assignmentService'
import { processService } from '@/services/processService'
import type { Process } from '@/types/domain'
import { ProcessTile } from './ProcessTile'

interface Props {
  process: Process | null
  onClose: () => void
  onDeleted?: (process: Process) => void
}

export function DeleteProcessDialog({ process, onClose, onDeleted }: Props) {
  if (!process) return null
  return <Content key={process.id} process={process} onClose={onClose} onDeleted={onDeleted} />
}

function Content({ process, onClose, onDeleted }: Props & { process: Process }) {
  const toast = useToast()
  // Subscribing keeps the impact current if data changes in another tab.
  const brands = useBrands()
  const employees = useEmployees()
  const impact = useMemo(() => assignmentService.impactOfDeletingProcess(process.id), [process.id, brands, employees]) // eslint-disable-line react-hooks/exhaustive-deps
  const [acknowledged, setAcknowledged] = useState(false)
  const [busy, setBusy] = useState<'delete' | 'deactivate' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const blocked = impact.blockingBrands.length > 0
  const hasImpact = impact.brands.length > 0 || impact.trained.length > 0

  const remove = async () => {
    setBusy('delete')
    try {
      await assignmentService.deleteProcess(process.id)
      toast({ title: 'Process deleted', description: `${process.name} was removed from ${impact.brands.length} brand(s) and ${impact.trained.length} employee profile(s).`, tone: 'success' })
      onDeleted?.(process)
      onClose()
    } catch (err) {
      setError(err instanceof AssignmentError ? err.message : 'Could not delete the process.')
    } finally {
      setBusy(null)
    }
  }

  const deactivate = async () => {
    setBusy('deactivate')
    try {
      await processService.update(process.id, { ...process, status: 'inactive' })
      toast({ title: 'Process deactivated', description: `${process.name} keeps its brands and assignments but no longer requires staffing.`, tone: 'success' })
      onClose()
    } finally {
      setBusy(null)
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={`Delete ${process.name}?`}
      description="This removes the process from the catalogue, from every brand that runs it, and from every employee’s skills and assignments."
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
          <button type="button" className="btn btn-secondary" onClick={onClose} disabled={!!busy}>
            Cancel
          </button>
          {process.status === 'active' && hasImpact && (
            <button type="button" className="btn btn-secondary" onClick={() => void deactivate()} disabled={!!busy}>
              {busy === 'deactivate' ? <LoaderCircle className="size-4 animate-spin" /> : <CirclePause className="size-4" />} Deactivate instead
            </button>
          )}
          <button type="button" className="btn btn-danger" onClick={() => void remove()} disabled={!!busy || blocked || (hasImpact && !acknowledged)}>
            {busy === 'delete' ? <LoaderCircle className="size-4 animate-spin" /> : <Trash2 className="size-4" />} Delete process
          </button>
        </>
      }
    >
      <div className="flex items-center gap-3 rounded-xl border border-border bg-surface-muted/50 p-3">
        <ProcessTile process={process} />
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold">{process.name}</p>
          <p className="truncate text-xs text-muted">
            {process.shortName} · {process.custom ? 'Custom process' : 'Standard process'}
          </p>
        </div>
      </div>

      {blocked ? (
        <div className="mt-4 flex gap-2.5 rounded-xl border border-danger/20 bg-danger/5 p-3 text-sm">
          <TriangleExclamationPoint className="mt-0.5 size-4 shrink-0 text-danger" aria-hidden="true" />
          <p>
            <strong>{impact.blockingBrands.map((b) => b.name).join(', ')}</strong> only run{impact.blockingBrands.length === 1 ? 's' : ''} this process. A brand needs at least one
            process — add another process to {impact.blockingBrands.length === 1 ? 'it' : 'them'} first, or deactivate this process instead.
          </p>
        </div>
      ) : hasImpact ? (
        <div className="mt-4 space-y-3">
          <ul className="space-y-1 rounded-xl border border-danger/20 bg-danger/5 p-3 text-sm">
            <li>
              Removed from <strong>{impact.brands.length}</strong> brand{impact.brands.length === 1 ? '' : 's'}
              {impact.brands.length > 0 && `: ${impact.brands.map((b) => b.name).join(', ')}`}.
            </li>
            <li>
              <strong>{impact.assigned.length}</strong> employee{impact.assigned.length === 1 ? ' loses' : 's lose'} their assignment; <strong>{impact.trained.length}</strong> lose
              {impact.trained.length === 1 ? 's' : ''} it as a trained skill.
            </li>
            <li>Brand-specific operating rules for this process are deleted.</li>
          </ul>
          <label className="flex cursor-pointer items-start gap-2.5 text-sm">
            <input type="checkbox" className="mt-0.5 size-4 accent-danger" checked={acknowledged} onChange={(e) => setAcknowledged(e.target.checked)} />
            I understand the impact and want to delete this process.
          </label>
        </div>
      ) : (
        <p className="mt-4 text-sm text-muted">No brands or employees use this process, so nothing else is affected.</p>
      )}
    </Modal>
  )
}
