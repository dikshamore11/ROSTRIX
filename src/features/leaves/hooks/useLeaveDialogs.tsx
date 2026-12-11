import { useCallback, useState } from 'react'
import type { LeaveRequest, LeaveRequestInput } from '@/types/domain'
import { DeleteLeaveDialog } from '../components/DeleteLeaveDialog'
import { LeaveDecisionDialog, type LeaveDecision, type LeaveDecisionState } from '../components/LeaveDecisionDialog'
import { LeaveDetailsModal } from '../components/LeaveDetailsModal'
import { LeaveFormDrawer, type LeaveFormState } from '../components/LeaveFormDrawer'

interface Options {
  onSaved?: (leave: LeaveRequest, mode: 'create' | 'edit') => void
  onDecided?: (leave: LeaveRequest) => void
}

/** Owns every leave dialog (apply/edit, details, approve/reject, delete). Render `dialogs` once. */
export function useLeaveDialogs({ onSaved, onDecided }: Options = {}) {
  const [form, setForm] = useState<LeaveFormState>(null)
  const [viewing, setViewing] = useState<string | null>(null)
  const [decision, setDecision] = useState<LeaveDecisionState>(null)
  const [deleting, setDeleting] = useState<string | null>(null)

  const openApply = useCallback((prefill?: Partial<LeaveRequestInput>) => setForm({ mode: 'create', prefill }), [])
  const openDecision = (leave: LeaveRequest, d: LeaveDecision) => setDecision({ leaveId: leave.id, decision: d })
  const openEdit = (leave: LeaveRequest) => {
    setViewing(null)
    setForm({ mode: 'edit', leave })
  }
  const openDelete = (leave: LeaveRequest) => {
    setViewing(null)
    setDeleting(leave.id)
  }

  return {
    openApply,
    openEdit,
    openView: (leave: LeaveRequest) => setViewing(leave.id),
    openDecision,
    openDelete,
    dialogs: (
      <>
        <LeaveFormDrawer state={form} onClose={() => setForm(null)} onSaved={onSaved} />
        <LeaveDetailsModal leaveId={viewing} onClose={() => setViewing(null)} onDecide={openDecision} onEdit={openEdit} onDelete={openDelete} />
        <LeaveDecisionDialog state={decision} onClose={() => setDecision(null)} onDecided={onDecided} />
        <DeleteLeaveDialog leaveId={deleting} onClose={() => setDeleting(null)} />
      </>
    ),
  }
}
