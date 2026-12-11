import { Badge } from '@/components/ui/Badge'
import { LEAVE_STATUS } from '@/lib/leaves'
import type { ApprovalStatus, LeaveTypeConfig } from '@/types/domain'
import { cn } from '@/utils/cn'

export function LeaveStatusBadge({ status }: { status: ApprovalStatus }) {
  const meta = LEAVE_STATUS[status]
  return (
    <Badge tone={meta.tone} dot>
      {meta.label}
    </Badge>
  )
}

/** Type name with its colour swatch (text stays in text ink). */
export function LeaveTypeBadge({ type, fallback, className }: { type: LeaveTypeConfig | undefined; fallback?: string; className?: string }) {
  return (
    <span
      className={cn(
        'inline-flex max-w-full items-center gap-1.5 rounded-full border border-border bg-surface px-2 py-0.5 text-xs font-medium whitespace-nowrap',
        className,
      )}
    >
      <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: type?.color ?? '#94a3b8' }} aria-hidden="true" />
      <span className="truncate">{type?.name ?? fallback ?? 'Unknown type'}</span>
    </span>
  )
}
