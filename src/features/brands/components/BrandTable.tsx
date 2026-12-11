import { findPod } from '@/services/catalogService'
import type { Brand } from '@/types/domain'
import type { BrandRow } from '../directory'
import { BrandActions } from './BrandActions'
import { BrandLogo } from './BrandLogo'
import { BrandStatusBadge } from './BrandStatusBadge'
import { CoverageMeter } from './CoverageMeter'
import { ProcessBadge } from './ProcessBadge'
import { StaffStack } from './StaffStack'

interface Props {
  rows: BrandRow[]
  onView: (b: Brand) => void
  onEdit: (b: Brand) => void
  onDelete: (b: Brand) => void
}

const TH = 'px-3 py-3 font-medium whitespace-nowrap'

export function BrandTable({ rows, onView, onEdit, onDelete }: Props) {
  return (
    <div className="relative overflow-x-auto">
      <table className="w-full min-w-[1000px] text-left text-sm">
        <thead>
          <tr className="border-b border-border bg-surface-muted/60 text-xs text-muted">
            <th scope="col" className={`${TH} pl-5`}>Brand</th>
            <th scope="col" className={TH}>Brand ID</th>
            <th scope="col" className={TH}>Pod</th>
            <th scope="col" className={TH}>Processes</th>
            <th scope="col" className={TH}>Assigned employees</th>
            <th scope="col" className={TH}>Status</th>
            <th scope="col" className={`${TH} w-40`}>Coverage</th>
            <th scope="col" className={`${TH} pr-5 text-right`}>Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {rows.map(({ brand, coverage, staff }) => {
            const pod = findPod(brand.podId)
            return (
              <tr key={brand.id} onClick={() => onView(brand)} className="group cursor-pointer transition-colors hover:bg-brand-50/40">
                <td className="py-3 pr-3 pl-5">
                  <div className="flex items-center gap-3">
                    <BrandLogo brand={brand} />
                    <div className="min-w-0 max-w-[220px]">
                      <button
                        type="button"
                        onClick={(ev) => {
                          ev.stopPropagation()
                          onView(brand)
                        }}
                        className="block truncate text-left font-semibold group-hover:text-brand-700"
                      >
                        {brand.name}
                      </button>
                      <p className="truncate text-xs text-muted">{brand.industry}</p>
                    </div>
                  </div>
                </td>
                <td className="px-3 py-3 font-mono text-xs text-muted">{brand.id}</td>
                <td className="px-3 py-3">
                  {pod && (
                    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                      <span className="size-2 rounded-full" style={{ backgroundColor: pod.color }} aria-hidden="true" />
                      {pod.name}
                    </span>
                  )}
                </td>
                <td className="px-3 py-3">
                  <div className="flex gap-1">
                    {brand.processes.map((r) => (
                      <ProcessBadge key={r.processId} processId={r.processId} />
                    ))}
                  </div>
                </td>
                <td className="px-3 py-3">
                  <StaffStack staff={staff} />
                </td>
                <td className="px-3 py-3">
                  <BrandStatusBadge status={brand.status} />
                </td>
                <td className="px-3 py-3">
                  <CoverageMeter percent={coverage.percent} compact />
                  {coverage.understaffed.length > 0 && (
                    <p className="mt-1 text-[11px] font-medium text-danger">
                      {coverage.understaffed.length} process{coverage.understaffed.length > 1 ? 'es' : ''} need{coverage.understaffed.length === 1 ? 's' : ''} staff
                    </p>
                  )}
                </td>
                <td className="py-3 pr-5 pl-3">
                  <BrandActions brand={brand} onView={onView} onEdit={onEdit} onDelete={onDelete} className="justify-end" />
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
