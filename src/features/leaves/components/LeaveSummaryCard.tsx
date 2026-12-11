import { Avatar } from '@/components/ui/Avatar'
import { useEmployees } from '@/hooks/useEmployees'
import { useLeaveTypes } from '@/hooks/useLeaves'
import { usePods } from '@/hooks/usePods'
import type { LeaveRequest } from '@/types/domain'
import { formatDateRange } from '@/utils/date'
import { LeaveStatusBadge, LeaveTypeBadge } from './LeaveBadges'

/** Compact employee + request summary used at the top of leave dialogs. */
export function LeaveSummaryCard({ leave }: { leave: LeaveRequest }) {
  const employee = useEmployees().find((e) => e.id === leave.employeeId)
  const pod = usePods().find((p) => p.id === employee?.podId)
  const type = useLeaveTypes().find((t) => t.id === leave.typeId)
  return (
    <div className="flex items-center gap-3 rounded-xl border border-border bg-surface-muted/50 p-3">
      <Avatar name={employee?.name ?? leave.employeeId} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold">
          {employee?.name ?? 'Deleted employee'} <span className="font-mono text-xs font-normal text-muted">{leave.employeeId}</span>
        </p>
        <p className="truncate text-xs text-muted">
          {leave.id} · {pod ? `Pod ${pod.name}` : 'No pod'} · {formatDateRange(leave.startDate, leave.endDate)} · {leave.days} working day
          {leave.days === 1 ? '' : 's'}
        </p>
      </div>
      <div className="flex shrink-0 flex-col items-end gap-1">
        <LeaveStatusBadge status={leave.status} />
        <LeaveTypeBadge type={type} fallback={leave.typeId} />
      </div>
    </div>
  )
}
