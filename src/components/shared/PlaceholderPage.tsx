import { Construction } from 'lucide-react'
import type { AppRoute } from '@/lib/navigation'
import { NAV_ITEMS } from '@/lib/navigation'
import { PageHeader } from './PageHeader'

interface PlaceholderPageProps {
  path: AppRoute
}

/** Temporary page shell used until a feature is implemented. */
export function PlaceholderPage({ path }: PlaceholderPageProps) {
  const item = NAV_ITEMS.find((nav) => nav.path === path)
  const title = item?.label ?? 'Coming soon'
  const Icon = item?.icon ?? Construction

  return (
    <div className="page">
      <PageHeader title={title} description={item?.description} />
      <div className="card card-body flex flex-col items-center justify-center gap-3 py-16 text-center">
        <span className="grid size-12 place-items-center rounded-full bg-brand-50 text-brand-600 dark:bg-brand-950 dark:text-brand-300">
          <Icon className="size-6" aria-hidden="true" />
        </span>
        <h2 className="text-base">{title} module</h2>
        <p className="max-w-sm text-muted">This section is under construction.</p>
        <span className="badge badge-brand">Coming soon</span>
      </div>
    </div>
  )
}
