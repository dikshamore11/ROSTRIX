import { ArrowRight, Building, CircleCheck, TriangleExclamationPoint } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Badge } from '@/components/ui/Badge'
import { EmptyState } from '@/components/ui/EmptyState'
import { SectionCard } from '@/components/ui/SectionCard'
import { BrandLogo } from '@/features/brands/components/BrandLogo'
import { CoverageMeter } from '@/features/brands/components/CoverageMeter'
import { describeSchedule } from '@/lib/brands'
import { ROUTES } from '@/lib/navigation'
import { PROCESS_CATEGORY, PROCESS_PRIORITY, PROCESS_STATUS } from '@/lib/processes'
import { PROCESS_HEALTH, type ProcessOverview } from '@/services/coverageService'
import type { Process } from '@/types/domain'
import type { ProcessTabId } from './tabs'

interface Props {
  process: Process
  overview: ProcessOverview
  onOpenTab: (tab: ProcessTabId) => void
  onLinkBrands: () => void
}

export function OverviewTab({ process, overview, onOpenTab, onLinkBrands }: Props) {
  const details: Array<[string, string]> = [
    ['Process code', process.shortName],
    ['Category', PROCESS_CATEGORY[process.category].label],
    ['Type', process.custom ? 'Custom' : 'Standard'],
    ['Status', `${PROCESS_STATUS[process.status].label} — ${PROCESS_STATUS[process.status].description}`],
    ['Priority', PROCESS_PRIORITY[process.priority].label],
    ['Default minimum staff', `${process.defaultMinStaff} per brand per operating day`],
    ['Last updated', new Date(process.updatedAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })],
  ]

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
      <SectionCard title="About this process" className="xl:col-span-1">
        <p className="text-sm text-muted">{process.description || 'No description yet.'}</p>
        <dl className="mt-4 space-y-2.5 text-sm">
          {details.map(([k, v]) => (
            <div key={k} className="grid grid-cols-[9rem_1fr] gap-2">
              <dt className="text-muted">{k}</dt>
              <dd className="font-medium">{v}</dd>
            </div>
          ))}
        </dl>
      </SectionCard>

      <div className="space-y-6 xl:col-span-2">
        <SectionCard
          title="Brand health"
          description="Each brand configures its own minimum staffing and calendar for this process"
          action={
            overview.links.length > 0 && (
              <button type="button" className="btn btn-ghost h-8 text-xs" onClick={() => onOpenTab('brands')}>
                Manage <ArrowRight className="size-3.5" />
              </button>
            )
          }
          bodyClassName="p-0"
        >
          {overview.links.length === 0 ? (
            <EmptyState
              icon={Building}
              title="Not run for any brand"
              description="Assign brands to start tracking staffing for this process."
              action={
                process.status === 'active' && (
                  <button type="button" className="btn btn-primary" onClick={onLinkBrands}>
                    Assign brands
                  </button>
                )
              }
            />
          ) : (
            <ul className="divide-y divide-border">
              {overview.links.map((l) => (
                <li key={l.brand.id} className="flex flex-wrap items-center gap-3 px-5 py-3">
                  <BrandLogo brand={l.brand} size="sm" />
                  <div className="min-w-0 flex-1">
                    <Link to={`${ROUTES.brands}/${l.brand.id}?tab=processes`} className="block truncate text-sm font-semibold hover:text-brand-700">
                      {l.brand.name}
                    </Link>
                    <p className="truncate text-xs text-muted">
                      Min {l.coverage.minStaff}/day · {describeSchedule(l.coverage.schedule)}
                      {l.coverage.inherited ? ' (brand calendar)' : ' (own calendar)'} · {l.coverage.assigned.length} assigned
                    </p>
                  </div>
                  <div className="w-32">{l.tracked ? <CoverageMeter percent={l.coverage.percent} compact /> : <span className="text-xs text-muted">Not tracked</span>}</div>
                  {l.tracked ? <Badge tone={PROCESS_HEALTH[l.coverage.health].tone}>{PROCESS_HEALTH[l.coverage.health].label}</Badge> : <Badge>{l.brand.status === 'paused' ? 'Brand paused' : 'Inactive'}</Badge>}
                </li>
              ))}
            </ul>
          )}
        </SectionCard>

        <SectionCard title="Needs attention" description="Brands where this process is short of people over the next 14 days">
          {overview.attentionLinks.length === 0 ? (
            <p className="flex items-center gap-2 text-sm text-muted">
              <CircleCheck className="size-4 text-success" aria-hidden="true" />
              {process.status === 'inactive' ? 'Inactive processes carry no staffing requirement.' : 'No staffing issues for this process.'}
            </p>
          ) : (
            <ul className="space-y-2">
              {overview.attentionLinks.map((l) => (
                <li key={l.brand.id} className="flex items-start gap-2.5 rounded-xl border border-danger/15 bg-danger/5 p-3 text-sm">
                  <TriangleExclamationPoint className="mt-0.5 size-4 shrink-0 text-danger" aria-hidden="true" />
                  <p className="min-w-0 flex-1">
                    <strong>{l.brand.name}</strong> — {PROCESS_HEALTH[l.coverage.health].description} {l.coverage.assigned.length} assigned, {l.coverage.recommended} recommended,{' '}
                    {l.coverage.gapDays} short day{l.coverage.gapDays === 1 ? '' : 's'}.
                  </p>
                  <button type="button" className="shrink-0 text-xs font-semibold text-brand-600 hover:underline" onClick={() => onOpenTab('employees')}>
                    Assign
                  </button>
                </li>
              ))}
            </ul>
          )}
        </SectionCard>
      </div>
    </div>
  )
}
