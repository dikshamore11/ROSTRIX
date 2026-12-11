import { Avatar } from '@/components/ui/Avatar'
import type { Employee } from '@/types/domain'

/** Overlapping avatars + count, e.g. for "Assigned employees". */
export function StaffStack({ staff, max = 3 }: { staff: Employee[]; max?: number }) {
  if (staff.length === 0) return <span className="text-xs font-medium text-danger">None assigned</span>
  return (
    <span className="flex items-center gap-2" title={staff.map((e) => e.name).join(', ')}>
      <span className="flex -space-x-2">
        {staff.slice(0, max).map((e) => (
          <Avatar key={e.id} name={e.name} size="sm" className="ring-2 ring-surface" />
        ))}
      </span>
      <span className="text-xs font-medium whitespace-nowrap text-muted">
        {staff.length > max ? `+${staff.length - max} · ` : ''}
        {staff.length} total
      </span>
    </span>
  )
}
