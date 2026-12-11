import { Check, CircleCheck, CircleX, Clock, ExternalLink, FileText, PencilLine, Trash2, X } from 'lucide-react'
import { useMemo, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Modal } from '@/components/ui/Modal'
import { useBrands } from '@/hooks/useBrands'
import { useEmployees } from '@/hooks/useEmployees'
import { useLeaves, useLeaveTypes } from '@/hooks/useLeaves'
import { usePods } from '@/hooks/usePods'
import { LEAVE_STATUS } from '@/lib/leaves'
import { ROUTES } from '@/lib/navigation'
import { resolvePodLead } from '@/services/catalogService'
import { getLeaveImpact } from '@/services/leaveImpact'
import { countWorkingDays } from '@/services/leaveService'
import type { LeaveRequest } from '@/types/domain'
import { daysBetween, formatShortDate, parseIsoDate } from '@/utils/date'
import { PHASE_LABEL, phaseOf } from '../model'
import { LeaveImpactList } from './LeaveImpactList'
import { LeaveSummaryCard } from './LeaveSummaryCard'

interface Props {
  leaveId: string | null
  onClose: () => void
  onDecide: (leave: LeaveRequest, decision: 'approved' | 'rejected') => void
  onEdit: (leave: LeaveRequest) => void
  onDelete: (leave: LeaveRequest) => void
}

const fullDate = (iso: string) => parseIsoDate(iso).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })
const stamp = (iso: string) => new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' })

export function LeaveDetailsModal({ leaveId, onClose, onDecide, onEdit, onDelete }: Props) {
  const leave = useLeaves().find((l) => l.id === leaveId)
  const employees = useEmployees()
  const brands = useBrands()
  const pods = usePods()
  const type = useLeaveTypes().find((t) => t.id === leave?.typeId)
  const employee = employees.find((e) => e.id === leave?.employeeId)
  const pod = pods.find((p) => p.id === employee?.podId)
  const lead = pod ? resolvePodLead(pod.id, employees) : undefined
  const impact = useMemo(() => (leave ? getLeaveImpact(leave, employees, brands) : []), [leave, employees, brands])
  if (!leaveId || !leave) return null

  const breakdown = employee ? countWorkingDays(employee, leave.startDate, leave.endDate) : null
  const pending = leave.status === 'pending'

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title={`Leave request ${leave.id}`}
      description={`${type?.name ?? leave.typeId} · ${PHASE_LABEL[phaseOf(leave)]} · ${LEAVE_STATUS[leave.status].description}`}
      icon={
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-600 ring-1 ring-brand-100">
          <FileText className="size-5" />
        </span>
      }
      footer={
        <>
          <button type="button" className="btn btn-ghost mr-auto text-danger hover:bg-danger/10" onClick={() => onDelete(leave)}>
            <Trash2 className="size-4" /> Delete
          </button>
          {pending && (
            <>
              <button type="button" className="btn btn-secondary" onClick={() => onEdit(leave)}>
                <PencilLine className="size-4" /> Edit
              </button>
              <button type="button" className="btn btn-danger" onClick={() => onDecide(leave, 'rejected')}>
                <X className="size-4" /> Reject
              </button>
              <button type="button" className="btn btn-primary" onClick={() => onDecide(leave, 'approved')}>
                <Check className="size-4" /> Approve
              </button>
            </>
          )}
          {!pending && (
            <button type="button" className="btn btn-secondary" onClick={onClose}>
              Close
            </button>
          )}
        </>
      }
    >
      <div className="space-y-5">
        <LeaveSummaryCard leave={leave} />

        <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm sm:grid-cols-3">
          <Item label="Start">{fullDate(leave.startDate)}</Item>
          <Item label="End">{fullDate(leave.endDate)}</Item>
          <Item label="Working days">
            {leave.days} of {daysBetween(leave.startDate, leave.endDate)} calendar
          </Item>
          <Item label="Leave type">{type ? `${type.name} (${type.code}) · ${type.paid ? 'Paid' : 'Unpaid'}` : leave.typeId}</Item>
          <Item label="Pod / lead">{pod ? `${pod.name}${lead ? ` · ${lead.name}` : ''}` : '—'}</Item>
          <Item label="Employee">
            {employee ? (
              <Link
                to={`${ROUTES.employees}/${employee.id}?tab=leaves`}
                className="inline-flex items-center gap-1 font-medium text-brand-600 hover:underline"
                onClick={onClose}
              >
                View profile <ExternalLink className="size-3" />
              </Link>
            ) : (
              'Deleted'
            )}
          </Item>
        </dl>

        {breakdown && (breakdown.weeklyOffs.length > 0 || breakdown.holidays.length > 0) && (
          <p className="text-xs text-muted">
            Excluded: {breakdown.weeklyOffs.length} weekly off{breakdown.weeklyOffs.length === 1 ? '' : 's'}
            {breakdown.holidays.length > 0 && `, ${breakdown.holidays.map((h) => `${h.name} (${formatShortDate(h.date)})`).join(', ')}`}.
          </p>
        )}

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-xl border border-border p-3">
            <p className="text-xs font-medium text-muted">Reason</p>
            <p className="mt-1 text-sm">{leave.reason}</p>
          </div>
          <div className="rounded-xl border border-border p-3">
            <p className="text-xs font-medium text-muted">Notes</p>
            <p className="mt-1 text-sm">{leave.notes || <span className="text-muted">No notes.</span>}</p>
          </div>
        </div>

        <section>
          <h3 className="mb-2 text-sm font-semibold">Timeline</h3>
          <ol className="space-y-3 border-l border-border pl-4">
            <TimelineItem icon={Clock} tone="text-brand-600" title="Requested" at={stamp(leave.requestedAt)} />
            {leave.status === 'pending' ? (
              <TimelineItem icon={Clock} tone="text-warning" title="Awaiting decision" at="Not yet reviewed — does not affect availability" />
            ) : (
              <TimelineItem
                icon={leave.status === 'approved' ? CircleCheck : CircleX}
                tone={leave.status === 'approved' ? 'text-success' : 'text-danger'}
                title={`${LEAVE_STATUS[leave.status].label} by ${leave.decidedBy ?? '—'}`}
                at={leave.decidedAt ? stamp(leave.decidedAt) : ''}
                comment={leave.decisionComment}
              />
            )}
          </ol>
        </section>

        {leave.status !== 'rejected' && (
          <section>
            <h3 className="mb-2 text-sm font-semibold">{pending ? 'Staffing impact if approved' : 'Coverage during this leave'}</h3>
            <LeaveImpactList impact={impact} simulated={pending} />
          </section>
        )}
      </div>
    </Modal>
  )
}

function Item({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="mt-0.5 font-medium">{children}</dd>
    </div>
  )
}

function TimelineItem({ icon: Icon, tone, title, at, comment }: { icon: typeof Clock; tone: string; title: string; at: string; comment?: string }) {
  return (
    <li className="relative">
      <span className={`absolute top-0.5 -left-[25px] grid size-4.5 place-items-center rounded-full bg-surface ${tone}`}>
        <Icon className="size-4" aria-hidden="true" />
      </span>
      <p className="text-sm font-medium">{title}</p>
      <p className="text-xs text-muted">{at}</p>
      {comment && <p className="mt-1 rounded-lg bg-surface-muted px-2.5 py-1.5 text-xs">“{comment}”</p>}
    </li>
  )
}
