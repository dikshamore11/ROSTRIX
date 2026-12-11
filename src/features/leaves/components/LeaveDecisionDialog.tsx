import { Check, LoaderCircle, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Field } from '@/components/ui/Field'
import { Modal } from '@/components/ui/Modal'
import { useToast } from '@/components/ui/toast-context'
import { useBrands } from '@/hooks/useBrands'
import { useEmployees } from '@/hooks/useEmployees'
import { useLeaves } from '@/hooks/useLeaves'
import { getLeaveImpact } from '@/services/leaveImpact'
import { leaveService, leaveTypeName } from '@/services/leaveService'
import type { LeaveRequest } from '@/types/domain'
import { cn } from '@/utils/cn'
import { LeaveImpactList } from './LeaveImpactList'
import { LeaveSummaryCard } from './LeaveSummaryCard'

export type LeaveDecision = 'approved' | 'rejected'
export type LeaveDecisionState = { leaveId: string; decision: LeaveDecision } | null

interface Props {
  state: LeaveDecisionState
  onClose: () => void
  onDecided?: (leave: LeaveRequest) => void
}

export function LeaveDecisionDialog({ state, onClose, onDecided }: Props) {
  if (!state) return null
  return <DecisionBody key={`${state.leaveId}-${state.decision}`} state={state} onClose={onClose} onDecided={onDecided} />
}

function DecisionBody({ state, onClose, onDecided }: Props & { state: NonNullable<LeaveDecisionState> }) {
  const toast = useToast()
  const leave = useLeaves().find((l) => l.id === state.leaveId)
  const employees = useEmployees()
  const brands = useBrands()
  const [comment, setComment] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const approve = state.decision === 'approved'

  const impact = useMemo(() => (leave && approve ? getLeaveImpact(leave, employees, brands) : []), [leave, approve, employees, brands])
  const employeeName = employees.find((e) => e.id === leave?.employeeId)?.name ?? leave?.employeeId

  if (!leave) return null
  const stale = leave.status !== 'pending'
  const caused = impact.reduce((s, i) => s + i.causedDays, 0)

  const confirm = () => {
    if (!approve && comment.trim().length < 3) {
      setError('Add a comment explaining the rejection.')
      document.getElementById('leave-decision-comment')?.focus()
      return
    }
    setBusy(true)
    try {
      const decided = leaveService.decide(leave.id, state.decision, comment)
      toast({
        title: approve ? 'Leave approved' : 'Leave rejected',
        description: `${employeeName} · ${leaveTypeName(decided.typeId)} (${decided.id})${approve ? ' · availability and coverage updated.' : '.'}`,
        tone: approve ? 'success' : 'warning',
      })
      onDecided?.(decided)
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not record the decision.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title={approve ? `Approve ${leave.id}?` : `Reject ${leave.id}?`}
      description={
        approve
          ? 'Approved leave immediately removes the employee from rosters, coverage and availability for these dates.'
          : 'Rejected requests never affect availability. The employee sees your comment.'
      }
      icon={
        <span className={cn('grid size-10 shrink-0 place-items-center rounded-xl', approve ? 'bg-success/10 text-success' : 'bg-danger/10 text-danger')}>
          {approve ? <Check className="size-5" /> : <X className="size-5" />}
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
          <button type="button" className={cn('btn', approve ? 'btn-primary' : 'btn-danger')} onClick={confirm} disabled={busy || stale}>
            {busy ? <LoaderCircle className="size-4 animate-spin" /> : approve ? <Check className="size-4" /> : <X className="size-4" />}
            {approve ? 'Approve leave' : 'Reject leave'}
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <LeaveSummaryCard leave={leave} />
        <p className="rounded-xl border border-border p-3 text-sm">
          <span className="text-xs font-medium text-muted">Reason · </span>
          {leave.reason}
        </p>
        {stale && (
          <p className="rounded-xl border border-warning/30 bg-warning/10 p-3 text-sm">
            This request was already {leave.status}. No further decision is needed.
          </p>
        )}
        {approve && !stale && (
          <section>
            <h3 className="mb-2 flex items-center justify-between text-sm font-semibold">
              Staffing impact
              {caused > 0 && (
                <span className="text-xs font-medium text-warning">
                  {caused} process-day{caused === 1 ? '' : 's'} drop below minimum
                </span>
              )}
            </h3>
            <LeaveImpactList impact={impact} simulated />
          </section>
        )}
        <Field
          label={approve ? 'Approval comment (optional)' : 'Reason for rejection'}
          htmlFor="leave-decision-comment"
          required={!approve}
          hint={`${comment.trim().length}/300`}
        >
          <textarea
            id="leave-decision-comment"
            rows={3}
            className={cn('input min-h-20 py-2', error && !approve && 'input-invalid')}
            value={comment}
            onChange={(e) => {
              setComment(e.target.value)
              setError('')
            }}
            placeholder={approve ? 'e.g. Cover arranged with the pod.' : 'e.g. Peak week on this brand — please choose other dates.'}
          />
        </Field>
      </div>
    </Modal>
  )
}
