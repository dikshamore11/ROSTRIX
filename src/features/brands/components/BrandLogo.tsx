import { brandInitials } from '@/lib/brands'
import type { Brand } from '@/types/domain'
import { cn } from '@/utils/cn'

const SIZE = {
  sm: 'size-8 rounded-lg text-[11px]',
  md: 'size-10 rounded-xl text-xs',
  lg: 'size-12 rounded-xl text-sm',
  xl: 'size-20 rounded-2xl text-2xl',
} as const

/** Monogram logo in the brand's colour (paused brands are desaturated). */
export function BrandLogo({ brand, size = 'md', className }: { brand: Pick<Brand, 'name' | 'color' | 'status'>; size?: keyof typeof SIZE; className?: string }) {
  return (
    <span
      className={cn('grid shrink-0 place-items-center font-bold tracking-tight text-white shadow-sm', SIZE[size], brand.status === 'paused' && 'opacity-60 grayscale', className)}
      style={{ background: `linear-gradient(135deg, ${brand.color}, ${brand.color}cc)` }}
      aria-hidden="true"
    >
      {brandInitials(brand.name)}
    </span>
  )
}
