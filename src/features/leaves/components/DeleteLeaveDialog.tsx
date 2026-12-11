import { LoaderCircle, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Modal } from '@/components/ui/Modal'
import { useToast } from '@/components/ui/toast-context'
import { useLeaves } from '@/hooks/useLeaves'
import { leaveService } from '@/services/leaveService'
import type { LeaveRequest } from '@/types/domain'
import { todayIso } from '../model'
import { LeaveSummaryCard } from './LeaveSummaryCard'

interface Props {
  leaveId: string | null
  onClose: () => void
  onDeleted?: (leave: LeaveRequest) => void
}

export function DeleteLeaveDialog({ leaveId, onClose, onDeleted }: Props) {
  const toast = useToast()
  const leave = useLeaves().find((l) => l.id === leaveId)
  const [busy, setBusy] = useState(false)
  if (!leaveId || !leave) return null

  const affectsAvailability = leave.status === 'approved' && leave.endDate >= todayIso()

  const remove = () => {
    setBusy(true)
    leaveService.remove(leave.id)
    toast({
      title: 'Leave request deleted',
      description: `${leave.id} was removed${affectsAvailability ? ' and availability restored' : ''}.`,
      tone: 'success',
    })
    setBusy(false)
    onDeleted?.(leave)
    onClose()
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={`Delete ${leave.id}?`}
      description="This permanently removes the request and its decision history."
      icon={
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-danger/10 text-danger">
          <Trash2 className="size-5" />
        </span>
      }
      footer={
        <>
          <button type="button" className="btn btn-secondary" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button type="button" className="btn btn-danger" onClick={remove} disabled={busy}>
            {busy ? <LoaderCircle className="size-4 animate-spin" /> : <Trash2 className="size-4" />} Delete request
          </button>
        </>
      }
    >
      <LeaveSummaryCard leave={leave} />
      <p className="mt-4 rounded-xl border border-border bg-surface-muted/40 p-3 text-sm">
        {affectsAvailability
          ? 'This leave is approved. Deleting it makes the employee available again on these dates, and rosters and coverage update immediately.'
          : leave.status === 'pending'
            ? 'This request is still pending, so deleting it has no effect on availability.'
            : leave.status === 'rejected'
              ? 'This request was rejected and never affected availability.'
              : 'This leave has already ended. Deleting it only changes historical records.'}
      </p>
    </Modal>
  )
}
