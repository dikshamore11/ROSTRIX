import type { Process } from '@/types/domain'
import { cn } from '@/utils/cn'

const SIZE = { sm: 'h-8 min-w-10 rounded-lg text-[11px]', md: 'h-10 min-w-12 rounded-xl text-xs', xl: 'h-20 min-w-20 rounded-2xl text-xl' } as const

/** Coloured code tile used as the process "logo". */
export function ProcessTile({ process, size = 'md', className }: { process: Pick<Process, 'shortName' | 'color' | 'status'>; size?: keyof typeof SIZE; className?: string }) {
  return (
    <span
      className={cn('grid shrink-0 place-items-center px-2 font-bold tracking-wide text-white shadow-sm', SIZE[size], process.status === 'inactive' && 'opacity-60 grayscale', className)}
      style={{ background: `linear-gradient(135deg, ${process.color}, ${process.color}cc)` }}
      aria-hidden="true"
    >
      {process.shortName}
    </span>
  )
}
