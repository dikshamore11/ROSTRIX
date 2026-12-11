import { LoaderCircle } from 'lucide-react'
import { cn } from '@/utils/cn'

export function PageLoader({ fullScreen = false }: { fullScreen?: boolean }) {
  return (
    <div className={cn('grid place-items-center', fullScreen ? 'min-h-svh' : 'py-24')} role="status">
      <LoaderCircle className="size-6 animate-spin text-brand-600" aria-hidden="true" />
      <span className="sr-only">Loading…</span>
    </div>
  )
}
