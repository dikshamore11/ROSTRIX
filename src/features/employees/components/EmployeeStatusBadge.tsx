import { Badge } from '@/components/ui/Badge'
import { EMPLOYMENT_STATUS } from '@/lib/workforce'
import type { EmploymentStatus } from '@/types/domain'

export function EmployeeStatusBadge({ status }: { status: EmploymentStatus }) {
  const meta = EMPLOYMENT_STATUS[status]
  return (
    <Badge tone={meta.tone} dot>
      {meta.label}
    </Badge>
  )
}
