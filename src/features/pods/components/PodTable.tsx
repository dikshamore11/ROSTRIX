import { Avatar } from '@/components/ui/Avatar'
import { CoverageMeter } from '@/features/brands/components/CoverageMeter'
import { ProcessBadge } from '@/features/brands/components/ProcessBadge'
import { BrandStack } from '@/features/processes/components/BrandStack'
import type { PodOverview } from '@/services/podMetrics'
import type { Pod } from '@/types/domain'
import { PodActions } from './PodActions'
import { PodStatusBadge } from './PodStatusBadge'
import { PodTile } from './PodTile'

interface Props {
  rows: PodOverview[]
  onView: (p: Pod) => void
  onEdit: (p: Pod) => void
  onDelete: (p: Pod) => void
}

const TH = 'px-2.5 py-3 font-medium whitespace-nowrap'

export function PodTable({ rows, onView, onEdit, onDelete }: Props) {
  return (
    <div className="relative overflow-x-auto">
      <table className="w-full min-w-[1040px] text-left text-sm">
        <thead>
          <tr className="border-b border-border bg-surface-muted/60 text-xs text-muted">
            <th scope="col" className={`${TH} pl-5`}>Pod</th>
            <th scope="col" className={TH}>Pod lead</th>
            <th scope="col" className={TH}>Team</th>
            <th scope="col" className={TH}>Brands</th>
            <th scope="col" className={TH}>Processes</th>
            <th scope="col" className={TH}>Status</th>
            <th scope="col" className={`${TH} w-36`}>Coverage</th>
            <th scope="col" className={`${TH} pr-5 text-right`}>Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {rows.map((o) => (
            <tr key={o.pod.id} onClick={() => onView(o.pod)} className="group cursor-pointer transition-colors hover:bg-brand-50/40">
              <td className="py-3 pr-2.5 pl-5">
                <div className="flex items-center gap-3">
                  <PodTile pod={o.pod} />
                  <div className="min-w-0 max-w-[180px]">
                    <button
                      type="button"
                      onClick={(ev) => {
                        ev.stopPropagation()
                        onView(o.pod)
                      }}
                      className="block truncate text-left font-semibold group-hover:text-brand-700"
                    >
                      Pod {o.pod.name}
                    </button>
                    <p className="font-mono text-[11px] text-muted">{o.pod.code}</p>
                  </div>
                </div>
              </td>
              <td className="px-2.5 py-3">
                {o.lead ? (
                  <div className="flex items-center gap-2">
                    <Avatar name={o.lead.name} size="sm" />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{o.lead.name}</p>
                      <p className="truncate text-[11px] text-muted">{o.lead.status === 'on_leave' ? 'On leave' : o.lead.id}</p>
                    </div>
                  </div>
                ) : (
                  <span className="text-xs font-medium text-danger">No lead</span>
                )}
              </td>
              <td className="px-2.5 py-3 whitespace-nowrap">
                <span className="font-semibold tabular-nums">{o.members.length}</span> <span className="text-xs text-muted">members</span>
                <p className="text-[11px] text-muted">
                  <span className="text-success">{o.active.length} active</span> · <span className={o.onLeave.length ? 'text-warning' : ''}>{o.onLeave.length} on leave</span>
                </p>
              </td>
              <td className="px-2.5 py-3">
                <BrandStack brands={o.brands} max={2} />
              </td>
              <td className="px-2.5 py-3">
                <div className="flex max-w-[170px] flex-wrap gap-1">
                  {o.processIds.length === 0 ? <span className="text-xs text-muted">—</span> : o.processIds.map((id) => <ProcessBadge key={id} processId={id} />)}
                </div>
              </td>
              <td className="px-2.5 py-3">
                <PodStatusBadge status={o.pod.status} />
              </td>
              <td className="px-2.5 py-3">
                {o.coverage === null ? <span className="text-xs text-muted">Not tracked</span> : <CoverageMeter percent={o.coverage} compact />}
                {o.issues.length > 0 && (
                  <p className="mt-1 max-w-[150px] truncate text-[11px] font-medium text-danger" title={o.issues.join('\n')}>
                    {o.issues.length === 1 ? o.issues[0] : `${o.issues.length} issues`}
                  </p>
                )}
              </td>
              <td className="py-3 pr-5 pl-2.5">
                <PodActions pod={o.pod} onEdit={onEdit} onDelete={onDelete} className="justify-end" />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
