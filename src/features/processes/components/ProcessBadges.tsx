import { Badge } from '@/components/ui/Badge'
import { PROCESS_PRIORITY, PROCESS_STATUS } from '@/lib/processes'
import { PROCESS_COVERAGE_STATUS, type ProcessStatusLevel } from '@/services/coverageService'
import type { ProcessPriority, ProcessStatus } from '@/types/domain'

export function ProcessStatusBadge({ status }: { status: ProcessStatus }) {
  return (
    <Badge tone={PROCESS_STATUS[status].tone} dot>
      {PROCESS_STATUS[status].label}
    </Badge>
  )
}

export function PriorityBadge({ priority }: { priority: ProcessPriority }) {
  return <Badge tone={PROCESS_PRIORITY[priority].tone}>{PROCESS_PRIORITY[priority].label}</Badge>
}

export function CoverageStatusBadge({ status }: { status: ProcessStatusLevel }) {
  const meta = PROCESS_COVERAGE_STATUS[status]
  return (
    <span title={meta.description}>
      <Badge tone={meta.tone}>{meta.label}</Badge>
    </span>
  )
}
