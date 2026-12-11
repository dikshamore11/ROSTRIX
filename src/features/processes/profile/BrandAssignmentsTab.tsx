import { Building, PencilLine, Plus, Unlink, UserPlus } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Badge } from '@/components/ui/Badge'
import { EmptyState } from '@/components/ui/EmptyState'
import { BrandLogo } from '@/features/brands/components/BrandLogo'
import type { ConfirmRequest } from '@/features/brands/components/ConfirmDialog'
import { CoverageMeter } from '@/features/brands/components/CoverageMeter'
import { StaffStack } from '@/features/brands/components/StaffStack'
import { describeSchedule } from '@/lib/brands'
import { ROUTES } from '@/lib/navigation'
import { assignmentService } from '@/services/assignmentService'
import { PROCESS_HEALTH, type ProcessOverview } from '@/services/coverageService'
import type { Brand, Process } from '@/types/domain'

interface Props {
  process: Process
  overview: ProcessOverview
  onLinkBrands: () => void
  onEditRule: (brand: Brand) => void
  onAssign: (brand: Brand) => void
  onConfirm: (request: ConfirmRequest) => void
}

const TH = 'px-3 py-3 font-medium whitespace-nowrap'

export function BrandAssignmentsTab({ process, overview, onLinkBrands, onEditRule, onAssign, onConfirm }: Props) {
  const inactive = process.status === 'inactive'

  const unlink = (brand: Brand, assigned: number) =>
    onConfirm({
      title: `Remove ${process.shortName} from ${brand.name}?`,
      description: `${brand.name}'s operating rule for ${process.name} is deleted.`,
      body: (
        <p className="text-sm text-muted">
          {assigned > 0 ? (
            <>
              <strong className="text-foreground">{assigned}</strong> employee{assigned === 1 ? '' : 's'} will no longer handle {process.shortName} for {brand.name}. Their other assignments and
              trained skills are kept.
            </>
          ) : (
            'No employees are assigned to this process on this brand.'
          )}
        </p>
      ),
      confirmLabel: 'Remove brand',
      onConfirm: () => assignmentService.removeProcessFromBrand(brand.id, process.id),
    })

  return (
    <section className="card overflow-hidden">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-4">
        <div>
          <h2 className="section-title">Brand assignments</h2>
          <p className="section-subtitle">Every brand has its own minimum staffing and operating calendar for {process.shortName}.</p>
        </div>
        <button type="button" className="btn btn-primary h-9" onClick={onLinkBrands} disabled={inactive} title={inactive ? 'Activate this process before assigning brands' : undefined}>
          <Plus className="size-4" /> Assign brands
        </button>
      </header>

      {overview.links.length === 0 ? (
        <EmptyState icon={Building} title="No brands run this process" description={inactive ? 'Activate the process to assign brands.' : 'Assign one or more brands to start staffing it.'} />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[960px] text-left text-sm">
            <thead>
              <tr className="border-b border-border bg-surface-muted/60 text-xs text-muted">
                <th scope="col" className={`${TH} pl-5`}>Brand</th>
                <th scope="col" className={TH}>Min. staff</th>
                <th scope="col" className={TH}>Operating calendar</th>
                <th scope="col" className={TH}>Employees</th>
                <th scope="col" className={`${TH} w-36`}>Coverage</th>
                <th scope="col" className={TH}>Health</th>
                <th scope="col" className={`${TH} pr-5 text-right`}>Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {overview.links.map((l) => {
                const only = l.brand.processes.length <= 1
                return (
                  <tr key={l.brand.id}>
                    <td className="py-3 pr-3 pl-5">
                      <div className="flex items-center gap-3">
                        <BrandLogo brand={l.brand} size="sm" />
                        <div className="min-w-0">
                          <Link to={`${ROUTES.brands}/${l.brand.id}?tab=processes`} className="block truncate font-semibold hover:text-brand-700">
                            {l.brand.name}
                          </Link>
                          <p className="font-mono text-[11px] text-muted">{l.brand.id}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-3">
                      <span className="font-semibold tabular-nums">{l.coverage.minStaff}</span>
                      <span className="text-xs text-muted">/day</span>
                      <p className="text-[11px] text-muted">{l.coverage.recommended} recommended</p>
                    </td>
                    <td className="px-3 py-3">
                      <p className="text-xs">{describeSchedule(l.coverage.schedule)}</p>
                      <Badge tone={l.coverage.inherited ? 'neutral' : 'brand'} className="mt-1">
                        {l.coverage.inherited ? 'Brand calendar' : 'Own calendar'}
                      </Badge>
                    </td>
                    <td className="px-3 py-3">
                      <StaffStack staff={l.coverage.assigned} />
                    </td>
                    <td className="px-3 py-3">{l.tracked ? <CoverageMeter percent={l.coverage.percent} compact /> : <span className="text-xs text-muted">Not tracked</span>}</td>
                    <td className="px-3 py-3">
                      {l.tracked ? <Badge tone={PROCESS_HEALTH[l.coverage.health].tone}>{PROCESS_HEALTH[l.coverage.health].label}</Badge> : <Badge>{l.brand.status === 'paused' ? 'Brand paused' : 'Inactive'}</Badge>}
                    </td>
                    <td className="py-3 pr-5 pl-3">
                      <div className="flex justify-end gap-0.5">
                        <button
                          type="button"
                          className="grid size-8 place-items-center rounded-lg text-muted hover:bg-brand-50 hover:text-brand-600 disabled:opacity-40"
                          onClick={() => onAssign(l.brand)}
                          disabled={inactive}
                          title={inactive ? 'Process is inactive' : 'Assign employees'}
                          aria-label={`Assign employees on ${l.brand.name}`}
                        >
                          <UserPlus className="size-4" />
                        </button>
                        <button
                          type="button"
                          className="grid size-8 place-items-center rounded-lg text-muted hover:bg-brand-50 hover:text-brand-600"
                          onClick={() => onEditRule(l.brand)}
                          title="Edit operating rule"
                          aria-label={`Edit operating rule for ${l.brand.name}`}
                        >
                          <PencilLine className="size-4" />
                        </button>
                        <button
                          type="button"
                          className="grid size-8 place-items-center rounded-lg text-muted hover:bg-danger/10 hover:text-danger disabled:opacity-40 disabled:hover:bg-transparent"
                          onClick={() => unlink(l.brand, l.coverage.assigned.length)}
                          disabled={only}
                          title={only ? `${l.brand.name} must run at least one process` : 'Remove brand'}
                          aria-label={`Remove ${l.brand.name}`}
                        >
                          <Unlink className="size-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
