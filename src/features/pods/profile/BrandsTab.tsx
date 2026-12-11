import { ArrowRightLeft, Building, Plus } from 'lucide-react'
import { Link } from 'react-router-dom'
import { EmptyState } from '@/components/ui/EmptyState'
import { BrandLogo } from '@/features/brands/components/BrandLogo'
import { BrandStatusBadge } from '@/features/brands/components/BrandStatusBadge'
import { CoverageMeter } from '@/features/brands/components/CoverageMeter'
import { ProcessBadge } from '@/features/brands/components/ProcessBadge'
import { brandIdsOf } from '@/lib/assignments'
import { ROUTES } from '@/lib/navigation'
import type { BrandCoverage } from '@/services/coverageService'
import type { PodOverview } from '@/services/podMetrics'
import type { Brand, Employee } from '@/types/domain'

interface Props {
  overview: PodOverview
  employees: Employee[]
  coverageMap: Map<string, BrandCoverage>
  onAllocate: () => void
  onMove: (brand: Brand) => void
}

const TH = 'px-3 py-3 font-medium whitespace-nowrap'

export function BrandsTab({ overview: o, employees, coverageMap, onAllocate, onMove }: Props) {
  const inactive = o.pod.status === 'inactive'
  return (
    <section className="card overflow-hidden">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-4">
        <div>
          <h2 className="section-title">Brands</h2>
          <p className="section-subtitle">Brands owned by Pod {o.pod.name}. Staff can also come from other pods.</p>
        </div>
        <button type="button" className="btn btn-primary h-9" onClick={onAllocate} disabled={inactive} title={inactive ? 'Activate the pod to allocate brands' : undefined}>
          <Plus className="size-4" /> Allocate brands
        </button>
      </header>
      {o.brands.length === 0 ? (
        <EmptyState icon={Building} title="No brands allocated" description="Allocate brands from other pods to this team." />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[860px] text-left text-sm">
            <thead>
              <tr className="border-b border-border bg-surface-muted/60 text-xs text-muted">
                <th scope="col" className={`${TH} pl-5`}>Brand</th>
                <th scope="col" className={TH}>Status</th>
                <th scope="col" className={TH}>Processes</th>
                <th scope="col" className={TH}>Staff</th>
                <th scope="col" className={`${TH} w-36`}>Coverage</th>
                <th scope="col" className={`${TH} pr-5 text-right`}>Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {o.brands.map((b) => {
                const staff = employees.filter((e) => e.status !== 'inactive' && brandIdsOf(e).includes(b.id))
                const own = staff.filter((e) => e.podId === o.pod.id).length
                const c = coverageMap.get(b.id)
                return (
                  <tr key={b.id}>
                    <td className="py-3 pr-3 pl-5">
                      <div className="flex items-center gap-3">
                        <BrandLogo brand={b} size="sm" />
                        <div className="min-w-0">
                          <Link to={`${ROUTES.brands}/${b.id}`} className="block truncate font-semibold hover:text-brand-700">
                            {b.name}
                          </Link>
                          <p className="truncate text-[11px] text-muted">
                            {b.id} · {b.industry}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-3">
                      <BrandStatusBadge status={b.status} />
                    </td>
                    <td className="px-3 py-3">
                      <div className="flex flex-wrap gap-1">
                        {b.processes.map((r) => (
                          <ProcessBadge key={r.processId} processId={r.processId} />
                        ))}
                      </div>
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap">
                      <span className="font-semibold tabular-nums">{staff.length}</span> <span className="text-xs text-muted">assigned</span>
                      <p className="text-[11px] text-muted">
                        {own} from this pod · {staff.length - own} cross-pod
                      </p>
                    </td>
                    <td className="px-3 py-3">
                      {c?.tracked ? <CoverageMeter percent={c.percent} compact /> : <span className="text-xs text-muted">Not tracked</span>}
                      {c && c.understaffed.length > 0 && <p className="mt-1 text-[11px] font-medium text-danger">{c.understaffed.length} understaffed</p>}
                    </td>
                    <td className="py-3 pr-5 pl-3 text-right">
                      <button type="button" className="btn btn-secondary h-8 px-2.5 text-xs" onClick={() => onMove(b)} aria-label={`Move ${b.name} to another pod`}>
                        <ArrowRightLeft className="size-3.5" /> Move
                      </button>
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
