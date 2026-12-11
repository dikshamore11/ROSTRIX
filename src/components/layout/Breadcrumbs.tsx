import { ChevronRight, House } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link, useLocation, useMatches } from 'react-router-dom'
import { findNavMatch, ROUTES, type RouteHandle } from '@/lib/navigation'

export function Breadcrumbs() {
  const { pathname } = useLocation()
  const matches = useMatches()
  const match = findNavMatch(pathname)

  // Deepest route that contributes its own crumb (e.g. /employees/:id → employee name).
  const detail = [...matches].reverse().find((m) => (m.handle as RouteHandle | undefined)?.crumb)
  const detailCrumb = detail ? (detail.handle as RouteHandle).crumb?.(detail.params) : undefined

  const crumbs: Array<{ key: string; label: ReactNode; to?: string }> = []
  if (match && match.item.path !== ROUTES.dashboard) {
    if (match.section.label) crumbs.push({ key: 'section', label: match.section.label })
    crumbs.push({ key: 'item', label: match.item.label, to: detailCrumb ? match.item.path : undefined })
    if (detailCrumb) crumbs.push({ key: 'detail', label: detailCrumb })
  } else if (match) {
    crumbs.push({ key: 'item', label: 'Overview' })
  } else {
    crumbs.push({ key: 'item', label: 'Not found' })
  }

  return (
    <nav aria-label="Breadcrumb" className="min-w-0">
      <ol className="flex items-center gap-1.5 text-xs text-muted">
        <li>
          <Link to={ROUTES.dashboard} className="flex items-center gap-1.5 transition-colors hover:text-foreground">
            <House className="size-3.5" aria-hidden="true" />
            <span className="sr-only sm:not-sr-only">Home</span>
          </Link>
        </li>
        {crumbs.map((crumb, i) => {
          const last = i === crumbs.length - 1
          return (
            <li key={crumb.key} className="flex min-w-0 items-center gap-1.5">
              <ChevronRight className="size-3.5 shrink-0 text-muted/60" aria-hidden="true" />
              {crumb.to ? (
                <Link to={crumb.to} className="truncate transition-colors hover:text-foreground">
                  {crumb.label}
                </Link>
              ) : (
                <span className={last ? 'truncate font-medium text-foreground' : 'truncate'} aria-current={last ? 'page' : undefined}>
                  {crumb.label}
                </span>
              )}
            </li>
          )
        })}
      </ol>
    </nav>
  )
}
