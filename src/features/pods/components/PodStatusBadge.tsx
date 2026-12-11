import { Badge } from '@/components/ui/Badge'
import { POD_STATUS } from '@/lib/pods'
import type { PodStatus } from '@/types/domain'

export function PodStatusBadge({ status }: { status: PodStatus }) {
  return (
    <Badge tone={POD_STATUS[status].tone} dot>
      {POD_STATUS[status].label}
    </Badge>
  )
}
