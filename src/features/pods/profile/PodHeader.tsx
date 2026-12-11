import { Building, CalendarDays, Crown, Hash, PencilLine, ShieldCheck, Trash2, UserPlus, Users, Workflow } from 'lucide-react'
import { coverageTone } from '@/lib/brands'
import type { PodOverview } from '@/services/podMetrics'
import { parseIsoDate } from '@/utils/date'
import { PodStatusBadge } from '../components/PodStatusBadge'
import { PodTile } from '../components/PodTile'

interface Props {
  overview: PodOverview
  onAddMembers: () => void
  onChangeLead: () => void
  onEdit: () => void
  onDelete: () => void
}

export function PodHeader({ overview: o, onAddMembers, onChangeLead, onEdit, onDelete }: Props) {
  const { pod } = o
  const inactive = pod.status === 'inactive'
  return (
    <section className="card overflow-hidden">
      <div className="h-24 sm:h-28" style={{ backgroundImage: `linear-gradient(110deg, ${pod.color}e6, ${pod.color}99 45%, #8b5cf6aa 75%, #38bdf888)` }} aria-hidden="true" />
      <div className="px-5 pb-5 sm:px-6">
        <div className="-mt-10 flex flex-col gap-4 sm:-mt-12 sm:flex-row sm:items-start">
          <PodTile pod={pod} size="xl" className="ring-4 ring-surface" />
          <div className="min-w-0 flex-1 sm:pt-14">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="truncate text-xl font-semibold sm:text-2xl">Pod {pod.name}</h1>
              <PodStatusBadge status={pod.status} />
            </div>
            <p className="mt-0.5 line-clamp-2 text-sm text-muted">{pod.description || 'No description yet.'}</p>
          </div>
          <div className="flex flex-wrap gap-2 sm:pt-14">
            <button type="button" className="btn btn-primary h-10 rounded-xl" onClick={onAddMembers} disabled={inactive} title={inactive ? 'Activate the pod to add members' : undefined}>
              <UserPlus className="size-4" />
              Add members
            </button>
            <button type="button" className="btn btn-secondary h-10 rounded-xl" onClick={onChangeLead} disabled={inactive} title={inactive ? 'Activate the pod to change its lead' : undefined}>
              <Crown className="size-4" />
              {o.lead ? 'Change lead' : 'Assign lead'}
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
            <span className="font-mono text-xs font-medium text-foreground">{pod.code}</span>
          </span>
          <span className="flex items-center gap-1.5">
            <Crown className="size-4" aria-hidden="true" />
            {o.lead ? `Led by ${o.lead.name}` : <span className="font-medium text-danger">No pod lead</span>}
          </span>
          <span className="flex items-center gap-1.5">
            <Users className="size-4" aria-hidden="true" />
            {o.members.length} members · {o.active.length} active · {o.onLeave.length} on leave
          </span>
          <span className="flex items-center gap-1.5">
            <Building className="size-4" aria-hidden="true" />
            {o.brands.length} brand{o.brands.length === 1 ? '' : 's'}
          </span>
          <span className="flex items-center gap-1.5">
            <Workflow className="size-4" aria-hidden="true" />
            {o.processIds.length} process{o.processIds.length === 1 ? '' : 'es'}
          </span>
          <span className="flex items-center gap-1.5">
            <ShieldCheck className="size-4" aria-hidden="true" />
            {o.coverage === null ? (
              'Coverage not tracked'
            ) : (
              <span>
                <span className={`font-semibold ${coverageTone(o.coverage)}`}>{o.coverage}%</span> coverage · next 14 days
              </span>
            )}
          </span>
          <span className="flex items-center gap-1.5 text-xs">
            <CalendarDays className="size-3.5" aria-hidden="true" />
            Since {parseIsoDate(pod.createdAt.slice(0, 10)).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' })}
          </span>
        </div>
      </div>
    </section>
  )
}
