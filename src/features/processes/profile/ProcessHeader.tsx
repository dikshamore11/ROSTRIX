import { Building, CalendarDays, Gauge, Hash, PencilLine, ShieldCheck, Trash2, Users } from 'lucide-react'
import { coverageTone } from '@/lib/brands'
import { PROCESS_CATEGORY } from '@/lib/processes'
import type { ProcessOverview } from '@/services/coverageService'
import type { Process } from '@/types/domain'
import { parseIsoDate } from '@/utils/date'
import { CoverageStatusBadge, PriorityBadge, ProcessStatusBadge } from '../components/ProcessBadges'
import { ProcessTile } from '../components/ProcessTile'
import { summariseOperatingDays } from '../operatingSummary'

interface Props {
  process: Process
  overview: ProcessOverview
  onLinkBrands: () => void
  onEdit: () => void
  onDelete: () => void
}

export function ProcessHeader({ process, overview, onLinkBrands, onEdit, onDelete }: Props) {
  const inactive = process.status === 'inactive'
  const days = summariseOperatingDays(overview.links)
  return (
    <section className="card overflow-hidden">
      <div
        className="h-24 sm:h-28"
        style={{ backgroundImage: `linear-gradient(110deg, ${process.color}e6, ${process.color}99 45%, #8b5cf6aa 75%, #38bdf888)` }}
        aria-hidden="true"
      />
      <div className="px-5 pb-5 sm:px-6">
        <div className="-mt-10 flex flex-col gap-4 sm:-mt-12 sm:flex-row sm:items-start">
          <ProcessTile process={process} size="xl" className="ring-4 ring-surface" />
          <div className="min-w-0 flex-1 sm:pt-14">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="truncate text-xl font-semibold sm:text-2xl">{process.name}</h1>
              <ProcessStatusBadge status={process.status} />
              <PriorityBadge priority={process.priority} />
              <CoverageStatusBadge status={overview.status} />
            </div>
            <p className="mt-0.5 text-sm text-muted">
              {PROCESS_CATEGORY[process.category].label} · {process.custom ? 'Custom process' : 'Standard process'}
            </p>
          </div>
          <div className="flex flex-wrap gap-2 sm:pt-14">
            <button
              type="button"
              className="btn btn-primary h-10 rounded-xl"
              onClick={onLinkBrands}
              disabled={inactive}
              title={inactive ? 'Activate this process before assigning brands' : undefined}
            >
              <Building className="size-4" />
              Assign brands
            </button>
            <button type="button" className="btn btn-secondary h-10 rounded-xl" onClick={onEdit}>
              <PencilLine className="size-4" />
              Edit
            </button>
            <button type="button" className="btn h-10 rounded-xl border border-danger/30 bg-surface text-danger hover:bg-danger/10" onClick={onDelete}>
              <Trash2 className="size-4" />
              <span className="sr-only sm:not-sr-only">Delete</span>
            </button>
          </div>
        </div>

        <div className="mt-5 flex flex-wrap gap-x-6 gap-y-2 border-t border-border pt-4 text-sm text-muted">
          <span className="flex items-center gap-1.5">
            <Hash className="size-4" aria-hidden="true" />
            <span className="font-mono text-xs font-medium text-foreground">{process.shortName}</span>
          </span>
          <span className="flex items-center gap-1.5">
            <Building className="size-4" aria-hidden="true" />
            {overview.links.length} brand{overview.links.length === 1 ? '' : 's'}
          </span>
          <span className="flex items-center gap-1.5">
            <Users className="size-4" aria-hidden="true" />
            {overview.assigned.length} assigned
          </span>
          <span className="flex items-center gap-1.5">
            <Gauge className="size-4" aria-hidden="true" />
            {overview.requiredPerDay}/day required · default {process.defaultMinStaff} per brand
          </span>
          <span className="flex items-center gap-1.5" title={days.detail}>
            <CalendarDays className="size-4" aria-hidden="true" />
            {days.label}
          </span>
          <span className="flex items-center gap-1.5">
            <ShieldCheck className="size-4" aria-hidden="true" />
            {overview.percent === null ? (
              'Coverage not tracked'
            ) : (
              <span>
                <span className={`font-semibold ${coverageTone(overview.percent)}`}>{Math.round(overview.percent)}%</span> coverage · next 14 days
              </span>
            )}
          </span>
          <span className="flex items-center gap-1.5 text-xs">Added {parseIsoDate(process.createdAt.slice(0, 10)).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</span>
        </div>
      </div>
    </section>
  )
}
