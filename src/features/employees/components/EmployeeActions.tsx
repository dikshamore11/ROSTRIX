import { Eye, PencilLine, Trash2 } from 'lucide-react'
import type { MouseEvent } from 'react'
import type { Employee } from '@/types/domain'
import { cn } from '@/utils/cn'

interface EmployeeActionsProps {
  employee: Employee
  onView: (e: Employee) => void
  onEdit: (e: Employee) => void
  onDelete: (e: Employee) => void
  className?: string
}

const BUTTON = 'grid size-8 place-items-center rounded-lg text-muted transition-colors'

/** View / edit / delete icon buttons. Stops propagation so rows/cards stay clickable. */
export function EmployeeActions({ employee, onView, onEdit, onDelete, className }: EmployeeActionsProps) {
  const handle = (fn: (e: Employee) => void) => (event: MouseEvent) => {
    event.stopPropagation()
    fn(employee)
  }
  return (
    <div className={cn('flex items-center gap-0.5', className)}>
      <button type="button" onClick={handle(onView)} className={cn(BUTTON, 'hover:bg-brand-50 hover:text-brand-600')} title="View profile" aria-label={`View ${employee.name}`}>
        <Eye className="size-4" />
      </button>
      <button type="button" onClick={handle(onEdit)} className={cn(BUTTON, 'hover:bg-brand-50 hover:text-brand-600')} title="Edit" aria-label={`Edit ${employee.name}`}>
        <PencilLine className="size-4" />
      </button>
      <button type="button" onClick={handle(onDelete)} className={cn(BUTTON, 'hover:bg-danger/10 hover:text-danger')} title="Delete" aria-label={`Delete ${employee.name}`}>
        <Trash2 className="size-4" />
      </button>
    </div>
  )
}
