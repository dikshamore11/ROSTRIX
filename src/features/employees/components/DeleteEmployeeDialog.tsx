import { CalendarClock, LoaderCircle, Trash2, TriangleExclamationPoint, UserMinus, Users } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Avatar } from '@/components/ui/Avatar'
import { Modal } from '@/components/ui/Modal'
import { useToast } from '@/components/ui/toast-context'
import { SHIFTS } from '@/lib/workforce'
import { findBrand, findPod } from '@/services/catalogService'
import { podService } from '@/services/podService'
import { employeeService } from '@/services/employeeService'
import { getLeavesForEmployee, leaveService } from '@/services/leaveService'
import { rosterDraftService } from '@/services/rosterDraftService'
import { rosterPlanService } from '@/services/rosterPlanService'
import { getRosterImpact } from '@/services/rosterService'
import type { Employee } from '@/types/domain'
import { formatShortDate } from '@/utils/date'

interface Props {
  employee: Employee | null
  onClose: () => void
  onDeleted?: (employee: Employee) => void
}

export function DeleteEmployeeDialog({ employee, onClose, onDeleted }: Props) {
  if (!employee) return null
  return <DeleteDialogBody key={employee.id} employee={employee} onClose={onClose} onDeleted={onDeleted} />
}

function DeleteDialogBody({ employee, onClose, onDeleted }: Props & { employee: Employee }) {
  const toast = useToast()
  const [acknowledged, setAcknowledged] = useState(false)
  const [busy, setBusy] = useState<'delete' | 'deactivate' | null>(null)

  const impact = useMemo(() => {
    const roster = getRosterImpact(employee)
    return {
      roster,
      reports: employeeService.getDirectReports(employee.id).filter((e) => e.status !== 'inactive'),
      pendingLeaves: getLeavesForEmployee(employee.id).length,
    }
  }, [employee])

  const hasActiveAssignments = impact.roster.upcomingShifts > 0
  const needsAck = hasActiveAssignments || impact.reports.length > 0
  const pod = findPod(employee.podId)

  const remove = async () => {
    setBusy('delete')
    await employeeService.remove(employee.id)
    leaveService.removeForEmployee(employee.id)
    rosterPlanService.removeForEmployee(employee.id)
    rosterDraftService.removeForEmployee(employee.id)
    // A deleted lead leaves the pod without a lead (flagged on the Pods page).
    await podService.releaseLead(employee.id)
    toast({ title: 'Employee deleted', description: `${employee.name} (${employee.id}) was removed from the directory.`, tone: 'success' })
    onDeleted?.(employee)
    onClose()
  }

  const deactivate = async () => {
    setBusy('deactivate')
    await employeeService.update(employee.id, { ...employee, status: 'inactive' })
    toast({ title: 'Employee deactivated', description: `${employee.name} is now inactive and excluded from future rosters.`, tone: 'success' })
    onClose()
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="Delete employee?"
      description="This permanently removes the employee record. This action cannot be undone."
      icon={
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-danger/10 text-danger">
          <Trash2 className="size-5" aria-hidden="true" />
        </span>
      }
      footer={
        <>
          <button type="button" className="btn btn-secondary" onClick={onClose} disabled={!!busy}>
            Cancel
          </button>
          {hasActiveAssignments && employee.status !== 'inactive' && (
            <button type="button" className="btn btn-secondary" onClick={deactivate} disabled={!!busy}>
              {busy === 'deactivate' ? <LoaderCircle className="size-4 animate-spin" /> : <UserMinus className="size-4" />}
              Mark inactive instead
            </button>
          )}
          <button type="button" className="btn btn-danger" onClick={remove} disabled={!!busy || (needsAck && !acknowledged)}>
            {busy === 'delete' ? <LoaderCircle className="size-4 animate-spin" /> : <Trash2 className="size-4" />}
            Delete permanently
          </button>
        </>
      }
    >
      <div className="flex items-center gap-3 rounded-xl border border-border p-3">
        <Avatar name={employee.name} size="md" />
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold">{employee.name}</p>
          <p className="truncate text-xs text-muted">
            {employee.id} · {employee.designation} · Pod {pod?.name}
          </p>
        </div>
      </div>

      {needsAck ? (
        <div className="mt-4 rounded-xl border border-warning/40 bg-warning/10 p-4">
          <p className="flex items-center gap-2 text-sm font-semibold text-amber-800">
            <TriangleExclamationPoint className="size-4" aria-hidden="true" />
            This employee has active roster assignments
          </p>
          <ul className="mt-3 space-y-2 text-sm text-amber-900/90">
            {hasActiveAssignments && (
              <li className="flex gap-2">
                <CalendarClock className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                <span>
                  <strong>{impact.roster.upcomingShifts} scheduled shifts</strong> remaining this month will become unassigned
                  {impact.roster.brandIds.length > 0 && <> across {impact.roster.brandIds.map((b) => findBrand(b)?.name).join(', ')}</>}, reducing coverage.
                  {impact.roster.nextShift && (
                    <span className="block text-xs text-amber-800/80">
                      Next shift: {formatShortDate(impact.roster.nextShift.date)} · {SHIFTS[employee.shift].label} {SHIFTS[employee.shift].hours}
                    </span>
                  )}
                </span>
              </li>
            )}
            {impact.reports.length > 0 && (
              <li className="flex gap-2">
                <Users className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                <span>
                  <strong>{impact.reports.length} team members</strong> report to {employee.name.split(' ')[0]} and will need a new pod lead.
                </span>
              </li>
            )}
            {impact.pendingLeaves > 0 && (
              <li className="flex gap-2">
                <TriangleExclamationPoint className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                <span>{impact.pendingLeaves} leave request{impact.pendingLeaves === 1 ? '' : 's'} will also be deleted.</span>
              </li>
            )}
          </ul>
          <p className="mt-3 text-xs text-amber-900/80">
            Recommended: mark the employee <strong>inactive</strong> to keep history and release them from future rosters.
          </p>
          <label className="mt-4 flex cursor-pointer items-start gap-2.5 rounded-lg bg-surface/70 p-3 text-sm">
            <input
              type="checkbox"
              checked={acknowledged}
              onChange={(e) => setAcknowledged(e.target.checked)}
              className="mt-0.5 size-4 accent-danger"
            />
            <span>I understand the roster impact and want to permanently delete this employee.</span>
          </label>
        </div>
      ) : (
        <p className="mt-4 text-sm text-muted">
          {employee.name} has no upcoming roster assignments. Their record and history will be removed.
        </p>
      )}
    </Modal>
  )
}
