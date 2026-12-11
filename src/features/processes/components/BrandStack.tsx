import { BrandLogo } from '@/features/brands/components/BrandLogo'
import type { Brand } from '@/types/domain'

/** Overlapping brand monograms + count. */
export function BrandStack({ brands, max = 3 }: { brands: Brand[]; max?: number }) {
  if (brands.length === 0) return <span className="text-xs font-medium text-muted">No brands</span>
  return (
    <span className="flex items-center gap-2" title={brands.map((b) => b.name).join(', ')}>
      <span className="flex -space-x-2">
        {brands.slice(0, max).map((b) => (
          <BrandLogo key={b.id} brand={b} size="sm" className="ring-2 ring-surface" />
        ))}
      </span>
      <span className="text-xs font-medium whitespace-nowrap text-muted">
        {brands.length} brand{brands.length === 1 ? '' : 's'}
      </span>
    </span>
  )
}
