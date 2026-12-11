import { podInitials } from '@/lib/pods'
import type { Pod } from '@/types/domain'
import { cn } from '@/utils/cn'

const SIZE = { sm: 'size-8 rounded-lg text-[11px]', md: 'size-10 rounded-xl text-xs', xl: 'size-20 rounded-2xl text-2xl' } as const

/** Coloured monogram used as the pod "logo". */
export function PodTile({ pod, size = 'md', className }: { pod: Pick<Pod, 'name' | 'color' | 'status'>; size?: keyof typeof SIZE; className?: string }) {
  return (
    <span
      className={cn('grid shrink-0 place-items-center font-bold tracking-wide text-white shadow-sm', SIZE[size], pod.status === 'inactive' && 'opacity-60 grayscale', className)}
      style={{ background: `linear-gradient(135deg, ${pod.color}, ${pod.color}b3)` }}
      aria-hidden="true"
    >
      {podInitials(pod.name)}
    </span>
  )
}
