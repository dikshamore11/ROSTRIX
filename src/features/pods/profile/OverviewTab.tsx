import { CircleCheck, Clock, Crown, Mail, MapPin, Phone, TriangleExclamationPoint } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Avatar } from '@/components/ui/Avatar'
import { Badge } from '@/components/ui/Badge'
import { SectionCard } from '@/components/ui/SectionCard'
import { BrandLogo } from '@/features/brands/components/BrandLogo'
import { CoverageMeter } from '@/features/brands/components/CoverageMeter'
import { ROUTES } from '@/lib/navigation'
import { DESIGNATIONS, EMPLOYMENT_STATUS, formatShift } from '@/lib/workforce'
import type { BrandCoverage } from '@/services/coverageService'
import type { PodOverview } from '@/services/podMetrics'
import type { Employee } from '@/types/domain'
import type { PodTabId } from './tabs'

interface Props {
  overview: PodOverview
  coverageMap: Map<string, BrandCoverage>
  onOpenTab: (tab: PodTabId) => void
  onChangeLead: () => void
}

export function OverviewTab({ overview: o, coverageMap, onOpenTab, onChangeLead }: Props) {
  const lead = o.lead
  const reports = o.members.filter((e) => e.id !== lead?.id).sort((a, b) => DESIGNATIONS.indexOf(a.designation) - DESIGNATIONS.indexOf(b.designation) || a.name.localeCompare(b.name))
  const groups = DESIGNATIONS.map((d) => ({ designation: d, people: reports.filter((e) => e.designation === d) })).filter((g) => g.people.length)
  const misreporting = lead ? reports.filter((e) => e.podLeadId !== lead.id) : []

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
      <div className="space-y-6">
        <SectionCard
          title="Pod lead"
          action={
            o.pod.status === 'active' && (
              <button type="button" className="btn btn-ghost h-8 text-xs" onClick={onChangeLead}>
                <Crown className="size-3.5" /> {lead ? 'Change' : 'Assign'}
              </button>
            )
          }
        >
          {lead ? <LeadCard lead={lead} /> : <p className="text-sm text-danger">No active lead. Assign one so the team has a reporting line.</p>}
        </SectionCard>

        <SectionCard title="Health checks">
          {o.issues.length === 0 ? (
            <p className="flex items-center gap-2 text-sm text-muted">
              <CircleCheck className="size-4 text-success" aria-hidden="true" />
              Lead assigned, coverage on target and no understaffed processes.
            </p>
          ) : (
            <ul className="space-y-2">
              {o.issues.map((issue) => (
                <li key={issue} className="flex items-start gap-2 rounded-xl border border-danger/15 bg-danger/5 p-2.5 text-sm">
                  <TriangleExclamationPoint className="mt-0.5 size-4 shrink-0 text-danger" aria-hidden="true" />
                  {issue}
                </li>
              ))}
            </ul>
          )}
        </SectionCard>
      </div>

      <SectionCard title="Reporting structure" description={`${reports.length} member${reports.length === 1 ? '' : 's'} report to ${lead ? lead.name : 'no one yet'}`}>
        {lead && (
          <Link to={`${ROUTES.employees}/${lead.id}`} className="flex items-center gap-3 rounded-xl border border-amber-200 bg-amber-50/60 p-2.5 hover:border-amber-300">
            <Avatar name={lead.name} size="sm" />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold">{lead.name}</span>
              <span className="block text-xs text-muted">Pod Lead</span>
            </span>
            <Crown className="size-4 text-amber-500" aria-hidden="true" />
          </Link>
        )}
        <div className={lead ? 'mt-2 ml-5 border-l-2 border-border pl-4' : ''}>
          {groups.map((g) => (
            <div key={g.designation} className="mt-3 first:mt-1">
              <p className="mb-1 text-[11px] font-semibold tracking-wide text-muted uppercase">
                {g.designation} · {g.people.length}
              </p>
              <ul className="space-y-1">
                {g.people.map((e) => (
                  <li key={e.id}>
                    <Link to={`${ROUTES.employees}/${e.id}`} className="flex items-center gap-2 rounded-lg px-1.5 py-1 text-sm hover:bg-surface-muted">
                      <Avatar name={e.name} size="sm" />
                      <span className="min-w-0 flex-1 truncate">{e.name}</span>
                      {e.status !== 'active' && <Badge tone={EMPLOYMENT_STATUS[e.status].tone}>{EMPLOYMENT_STATUS[e.status].label}</Badge>}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
          {reports.length === 0 && <p className="text-sm text-muted">No other members yet.</p>}
        </div>
        {misreporting.length > 0 && (
          <p className="mt-3 text-xs text-warning">
            {misreporting.map((e) => e.name).join(', ')} report{misreporting.length === 1 ? 's' : ''} to someone else. Re-assign the lead to align reporting lines.
          </p>
        )}
      </SectionCard>

      <SectionCard
        title="Brands"
        description={`${o.brands.length} owned · ${o.trackedBrands} tracked`}
        action={
          <button type="button" className="btn btn-ghost h-8 text-xs" onClick={() => onOpenTab('brands')}>
            Manage
          </button>
        }
        bodyClassName="p-0"
      >
        {o.brands.length === 0 ? (
          <p className="px-5 pb-5 text-sm text-muted">No brands allocated yet.</p>
        ) : (
          <ul className="divide-y divide-border">
            {o.brands.map((b) => {
              const c = coverageMap.get(b.id)
              return (
                <li key={b.id} className="flex items-center gap-3 px-5 py-2.5">
                  <BrandLogo brand={b} size="sm" />
                  <Link to={`${ROUTES.brands}/${b.id}`} className="min-w-0 flex-1 truncate text-sm font-medium hover:text-brand-700">
                    {b.name}
                  </Link>
                  <div className="w-28">{c?.tracked ? <CoverageMeter percent={c.percent} compact /> : <span className="text-xs text-muted">Paused</span>}</div>
                </li>
              )
            })}
          </ul>
        )}
      </SectionCard>
    </div>
  )
}

function LeadCard({ lead }: { lead: Employee }) {
  return (
    <div>
      <Link to={`${ROUTES.employees}/${lead.id}`} className="flex items-center gap-3 hover:text-brand-700">
        <Avatar name={lead.name} size="md" />
        <span className="min-w-0">
          <span className="block truncate font-semibold">{lead.name}</span>
          <span className="block text-xs text-muted">
            {lead.id} · {EMPLOYMENT_STATUS[lead.status].label}
          </span>
        </span>
      </Link>
      <ul className="mt-4 space-y-2 text-sm">
        <li className="flex items-center gap-2">
          <Mail className="size-4 text-muted" aria-hidden="true" />
          <a href={`mailto:${lead.email}`} className="truncate hover:text-brand-700 hover:underline">
            {lead.email}
          </a>
        </li>
        <li className="flex items-center gap-2">
          <Phone className="size-4 text-muted" aria-hidden="true" />
          <a href={`tel:${lead.phone.replace(/\s/g, '')}`} className="hover:text-brand-700 hover:underline">
            {lead.phone}
          </a>
        </li>
        <li className="flex items-center gap-2">
          <MapPin className="size-4 text-muted" aria-hidden="true" />
          {lead.location}
        </li>
        <li className="flex items-center gap-2">
          <Clock className="size-4 text-muted" aria-hidden="true" />
          {formatShift(lead.shift)}
        </li>
      </ul>
    </div>
  )
}
