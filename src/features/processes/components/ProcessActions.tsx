import { Eye, PencilLine, Trash2 } from 'lucide-react'
import type { MouseEvent } from 'react'
import type { Process } from '@/types/domain'
import { cn } from '@/utils/cn'

interface Props {
  process: Process
  onView: (p: Process) => void
  onEdit: (p: Process) => void
  onDelete: (p: Process) => void
  className?: string
  /** Hide the view button where the row itself opens the process. */
  showView?: boolean
}

const BUTTON = 'grid size-8 place-items-center rounded-lg text-muted transition-colors'

export function ProcessActions({ process, onView, onEdit, onDelete, className, showView = true }: Props) {
  const handle = (fn: (p: Process) => void) => (event: MouseEvent) => {
    event.stopPropagation()
    fn(process)
  }
  return (
    <div className={cn('flex items-center gap-0.5', className)}>
      {showView && (
        <button
          type="button"
          onClick={handle(onView)}
          className={cn(BUTTON, 'hover:bg-brand-50 hover:text-brand-600')}
          title="View process"
          aria-label={`View ${process.name}`}
        >
          <Eye className="size-4" />
        </button>
      )}
      <button
        type="button"
        onClick={handle(onEdit)}
        className={cn(BUTTON, 'hover:bg-brand-50 hover:text-brand-600')}
        title="Edit"
        aria-label={`Edit ${process.name}`}
      >
        <PencilLine className="size-4" />
      </button>
      <button
        type="button"
        onClick={handle(onDelete)}
        className={cn(BUTTON, 'hover:bg-danger/10 hover:text-danger')}
        title="Delete"
        aria-label={`Delete ${process.name}`}
      >
        <Trash2 className="size-4" />
      </button>
    </div>
  )
}
