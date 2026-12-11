import { Badge } from '@/components/ui/Badge'
import { BRAND_STATUS } from '@/lib/brands'
import type { BrandStatus } from '@/types/domain'

export function BrandStatusBadge({ status }: { status: BrandStatus }) {
  const meta = BRAND_STATUS[status]
  return (
    <Badge tone={meta.tone} dot>
      {meta.label}
    </Badge>
  )
}
