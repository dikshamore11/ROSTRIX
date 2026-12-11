import type { ReactNode } from 'react'
import { cn } from '@/utils/cn'

interface SectionCardProps {
  title: string
  description?: string
  action?: ReactNode
  className?: string
  bodyClassName?: string
  children: ReactNode
}

/** Card with a titled header, used by every dashboard panel and chart. */
export function SectionCard({ title, description, action, className, bodyClassName, children }: SectionCardProps) {
  return (
    <section className={cn('card flex min-w-0 flex-col', className)}>
      <header className="flex flex-wrap items-start justify-between gap-3 px-5 pt-5">
        <div className="min-w-0">
          <h2 className="section-title">{title}</h2>
          {description && <p className="section-subtitle">{description}</p>}
        </div>
        {action && <div className="flex shrink-0 items-center gap-2">{action}</div>}
      </header>
      <div className={cn('flex-1 p-5', bodyClassName)}>{children}</div>
    </section>
  )
}
