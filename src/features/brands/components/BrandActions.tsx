import { Eye, PencilLine, Trash2 } from 'lucide-react'
import type { MouseEvent } from 'react'
import type { Brand } from '@/types/domain'
import { cn } from '@/utils/cn'

interface Props {
  brand: Brand
  onView: (b: Brand) => void
  onEdit: (b: Brand) => void
  onDelete: (b: Brand) => void
  className?: string
}

const BUTTON = 'grid size-8 place-items-center rounded-lg text-muted transition-colors'

/** View / edit / delete icon buttons; stop propagation so rows stay clickable. */
export function BrandActions({ brand, onView, onEdit, onDelete, className }: Props) {
  const handle = (fn: (b: Brand) => void) => (event: MouseEvent) => {
    event.stopPropagation()
    fn(brand)
  }
  return (
    <div className={cn('flex items-center gap-0.5', className)}>
      <button type="button" onClick={handle(onView)} className={cn(BUTTON, 'hover:bg-brand-50 hover:text-brand-600')} title="View brand" aria-label={`View ${brand.name}`}>
        <Eye className="size-4" />
      </button>
      <button type="button" onClick={handle(onEdit)} className={cn(BUTTON, 'hover:bg-brand-50 hover:text-brand-600')} title="Edit" aria-label={`Edit ${brand.name}`}>
        <PencilLine className="size-4" />
      </button>
      <button type="button" onClick={handle(onDelete)} className={cn(BUTTON, 'hover:bg-danger/10 hover:text-danger')} title="Delete" aria-label={`Delete ${brand.name}`}>
        <Trash2 className="size-4" />
      </button>
    </div>
  )
}
