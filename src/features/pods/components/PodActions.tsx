import { PencilLine, Trash2 } from 'lucide-react'
import type { MouseEvent } from 'react'
import type { Pod } from '@/types/domain'
import { cn } from '@/utils/cn'

interface Props {
  pod: Pod
  onEdit: (p: Pod) => void
  onDelete: (p: Pod) => void
  className?: string
}

const BUTTON = 'grid size-8 place-items-center rounded-lg text-muted transition-colors'

/** Edit / delete icon buttons; rows themselves open the pod. */
export function PodActions({ pod, onEdit, onDelete, className }: Props) {
  const handle = (fn: (p: Pod) => void) => (event: MouseEvent) => {
    event.stopPropagation()
    fn(pod)
  }
  return (
    <div className={cn('flex items-center gap-0.5', className)}>
      <button type="button" onClick={handle(onEdit)} className={cn(BUTTON, 'hover:bg-brand-50 hover:text-brand-600')} title="Edit" aria-label={`Edit Pod ${pod.name}`}>
        <PencilLine className="size-4" />
      </button>
      <button type="button" onClick={handle(onDelete)} className={cn(BUTTON, 'hover:bg-danger/10 hover:text-danger')} title="Delete" aria-label={`Delete Pod ${pod.name}`}>
        <Trash2 className="size-4" />
      </button>
    </div>
  )
}
