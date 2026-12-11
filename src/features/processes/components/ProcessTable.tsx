import { CoverageMeter } from '@/features/brands/components/CoverageMeter'
import { Avatar } from '@/components/ui/Avatar'
import { PROCESS_CATEGORY } from '@/lib/processes'
import type { Employee, Process } from '@/types/domain'
import type { ProcessRow } from '../directory'
import { summariseOperatingDays } from '../operatingSummary'
import { BrandStack } from './BrandStack'
import { ProcessActions } from './ProcessActions'
import { CoverageStatusBadge, PriorityBadge, ProcessStatusBadge } from './ProcessBadges'
import { ProcessTile } from './ProcessTile'

interface Props {
  rows: ProcessRow[]
  onView: (p: Process) => void
  onEdit: (p: Process) => void
  onDelete: (p: Process) => void
}

const TH = 'px-2.5 py-3 font-medium whitespace-nowrap'

export function ProcessTable({ rows, onView, onEdit, onDelete }: Props) {
  return (
    <div className="relative overflow-x-auto">
      <table className="w-full min-w-[1040px] text-left text-sm">
        <thead>
          <tr className="border-b border-border bg-surface-muted/60 text-xs text-muted">
            <th scope="col" className={`${TH} pl-5`}>Process</th>
            <th scope="col" className={TH}>Brands</th>
            <th scope="col" className={TH}>Employees</th>
            <th scope="col" className={TH}>Min. staffing</th>
            <th scope="col" className={TH}>Operating days</th>
            <th scope="col" className={TH}>Priority · Status</th>
            <th scope="col" className={`${TH} w-28`}>Coverage</th>
            <th scope="col" className={`${TH} pr-5 text-right`}>Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {rows.map(({ process, overview }) => {
            const days = summariseOperatingDays(overview.links)
            const tracked = overview.links.filter((l) => l.tracked).length
            return (
              <tr key={process.id} onClick={() => onView(process)} className="group cursor-pointer transition-colors hover:bg-brand-50/40">
                <td className="py-3 pr-2.5 pl-5">
                  <div className="flex items-center gap-3">
                    <ProcessTile process={process} />
                    <div className="min-w-0 max-w-[170px]">
                      <button
                        type="button"
                        onClick={(ev) => {
                          ev.stopPropagation()
                          onView(process)
                        }}
                        className="block text-left leading-snug font-semibold group-hover:text-brand-700"
                      >
                        {process.name}
                      </button>
                      <p className="truncate text-xs text-muted" title={process.description}>
                        <span className="font-mono">{process.shortName}</span> · {PROCESS_CATEGORY[process.category].label}
                        {process.custom && ' · Custom'}
                      </p>
                    </div>
                  </div>
                </td>
                <td className="px-2.5 py-3">
                  <BrandStack brands={overview.links.map((l) => l.brand)} max={2} />
                </td>
                <td className="px-2.5 py-3">
                  {overview.links.length === 0 ? <span className="text-xs text-muted">—</span> : <PeopleStack staff={overview.assigned} />}
                </td>
                <td className="px-2.5 py-3 whitespace-nowrap">
                  <span className="font-semibold tabular-nums">{overview.requiredPerDay}</span>
                  <span className="text-xs text-muted">/day</span>
                  <p className="text-[11px] text-muted">
                    {tracked ? `${tracked} brand${tracked === 1 ? '' : 's'}` : 'Not tracked'} · def. {process.defaultMinStaff}
                  </p>
                </td>
                <td className="max-w-[130px] px-2.5 py-3">
                  <p className="text-xs" title={days.detail}>
                    {days.label}
                  </p>
                </td>
                <td className="px-2.5 py-3">
                  <div className="flex flex-col items-start gap-1">
                    <PriorityBadge priority={process.priority} />
                    <ProcessStatusBadge status={process.status} />
                  </div>
                </td>
                <td className="px-2.5 py-3">
                  {overview.percent !== null && <CoverageMeter percent={overview.percent} compact />}
                  <div className={overview.percent !== null ? 'mt-1' : ''}>
                    <CoverageStatusBadge status={overview.status} />
                  </div>
                </td>
                <td className="py-3 pr-5 pl-2.5">
                  <ProcessActions process={process} onView={onView} onEdit={onEdit} onDelete={onDelete} className="justify-end" showView={false} />
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

/** Two avatars + headcount; compact enough for the process table. */
function PeopleStack({ staff }: { staff: Employee[] }) {
  if (staff.length === 0) return <span className="text-xs font-medium text-danger">None assigned</span>
  return (
    <span className="flex items-center gap-2" title={staff.map((e) => e.name).join(', ')}>
      <span className="flex -space-x-2">
        {staff.slice(0, 2).map((e) => (
          <Avatar key={e.id} name={e.name} size="sm" className="ring-2 ring-surface" />
        ))}
      </span>
      <span className="text-xs font-medium whitespace-nowrap text-muted">{staff.length} people</span>
    </span>
  )
}
