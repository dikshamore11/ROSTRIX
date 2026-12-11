import { Building, CalendarClock, CalendarDays, CircleCheck, Crown, Hash, ShieldCheck, Tag, TriangleExclamationPoint, Users, Workflow } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Avatar } from '@/components/ui/Avatar'
import { Badge } from '@/components/ui/Badge'
import { SectionCard } from '@/components/ui/SectionCard'
import { InfoList } from '@/features/employees/profile/InfoList'
import { useEmployees } from '@/hooks/useEmployees'
import { BRAND_STATUS, describeSchedule, HOLIDAY_POLICY } from '@/lib/brands'
import { ROUTES } from '@/lib/navigation'
import { findPod, findProcess, resolvePodLead } from '@/services/catalogService'
import { PROCESS_HEALTH, type BrandCoverage } from '@/services/coverageService'
import type { Brand } from '@/types/domain'
import { cn } from '@/utils/cn'
import { parseIsoDate } from '@/utils/date'
import { CoverageMeter } from '../components/CoverageMeter'
import { ProcessBadge } from '../components/ProcessBadge'
import { DayCoverageStrip } from './DayCoverageStrip'

interface Props {
  brand: Brand
  coverage: BrandCoverage
  onOpenTab: (tab: 'employees' | 'processes' | 'rules' | 'coverage') => void
}

export function OverviewTab({ brand, coverage, onOpenTab }: Props) {
  const employees = useEmployees()
  const pod = findPod(brand.podId)
  const lead = resolvePodLead(brand.podId, employees)
  const gapDays = new Set(coverage.gaps.map((g) => g.date)).size

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
      <div className="min-w-0 space-y-6 xl:col-span-2">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <MiniStat label="Coverage · 14 days" onClick={() => onOpenTab('coverage')}>
            <CoverageMeter percent={coverage.percent} compact />
          </MiniStat>
          <MiniStat label="Assigned employees" value={coverage.assignedCount} onClick={() => onOpenTab('employees')} />
          <MiniStat label="Processes" value={brand.processes.length} onClick={() => onOpenTab('processes')} />
          <MiniStat
            label="Gap days · 14 days"
            value={coverage.tracked ? gapDays : '—'}
            tone={gapDays ? 'text-danger' : 'text-success'}
            onClick={() => onOpenTab('coverage')}
          />
        </div>

        <SectionCard title="About" description={brand.description || 'No description yet.'}>
          <InfoList
            items={[
              { label: 'Brand ID', value: <span className="font-mono">{brand.id}</span>, icon: Hash },
              { label: 'Industry', value: brand.industry, icon: Tag },
              { label: 'Status', value: BRAND_STATUS[brand.status].label, icon: Building },
              { label: 'Assigned pod', value: pod ? `Pod ${pod.name}` : '—', icon: Users },
              { label: 'Operating calendar', value: describeSchedule(brand.schedule), icon: CalendarDays },
              { label: 'Public holiday policy', value: HOLIDAY_POLICY[brand.schedule.holidayPolicy].label, icon: CalendarClock },
              { label: 'Minimum daily coverage', value: `${brand.minDailyCoverage} employee${brand.minDailyCoverage === 1 ? '' : 's'} on duty`, icon: ShieldCheck },
              { label: 'Added on', value: parseIsoDate(brand.createdAt.slice(0, 10)).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' }), icon: CalendarDays },
            ]}
          />
        </SectionCard>

        <SectionCard
          title="Process staffing"
          description="Assigned headcount against each process's minimum"
          action={
            <button type="button" className="btn btn-ghost h-8 text-xs text-brand-600" onClick={() => onOpenTab('processes')}>
              Manage processes
            </button>
          }
          bodyClassName="p-0"
        >
          <ul className="divide-y divide-border">
            {coverage.processes.map((p) => {
              const health = PROCESS_HEALTH[p.health]
              return (
                <li key={p.processId} className="flex flex-wrap items-center gap-3 px-5 py-3">
                  <ProcessBadge processId={p.processId} />
                  <span className="min-w-0 flex-1 truncate text-sm font-medium">{findProcess(p.processId)?.name ?? p.processId}</span>
                  <span className="text-xs text-muted tabular-nums">
                    {p.assigned.length} assigned · min {p.minStaff}/day · recommended {p.recommended}
                  </span>
                  {coverage.tracked && <Badge tone={health.tone}>{health.label}</Badge>}
                </li>
              )
            })}
          </ul>
        </SectionCard>

        <SectionCard
          title="Next 7 days"
          description="Available vs required staff per operating day"
          action={
            <button type="button" className="btn btn-ghost h-8 text-xs text-brand-600" onClick={() => onOpenTab('coverage')}>
              Full forecast
            </button>
          }
        >
          <DayCoverageStrip days={coverage.days.slice(0, 7)} tracked={coverage.tracked} />
        </SectionCard>
      </div>

      <div className="min-w-0 space-y-6">
        <SectionCard title="Needs attention">
          {!coverage.tracked ? (
            <p className="text-sm text-muted">This brand is paused — no staffing is required until it is resumed.</p>
          ) : coverage.understaffed.length === 0 && coverage.gaps.length === 0 ? (
            <p className="flex items-center gap-2 text-sm font-medium text-success">
              <CircleCheck className="size-4" aria-hidden="true" /> Every operating day meets its minimum.
            </p>
          ) : (
            <ul className="space-y-3">
              {coverage.understaffed.map((p) => (
                <li key={p.processId} className={cn('flex gap-3 rounded-xl border p-3', p.health === 'at_risk' ? 'border-warning/30 bg-warning/5' : 'border-danger/20 bg-danger/5')}>
                  <TriangleExclamationPoint className={cn('mt-0.5 size-4 shrink-0', p.health === 'at_risk' ? 'text-warning' : 'text-danger')} aria-hidden="true" />
                  <div className="min-w-0 text-sm">
                    <p className="font-semibold">
                      {findProcess(p.processId)?.name} · {PROCESS_HEALTH[p.health].label}
                    </p>
                    <p className="text-xs text-muted">
                      {p.assigned.length} of {p.recommended} recommended assigned
                      {p.gapDays > 0 && ` · ${p.gapDays} gap day${p.gapDays > 1 ? 's' : ''}`}
                    </p>
                  </div>
                </li>
              ))}
              {coverage.gaps.some((g) => g.processId === null) && (
                <li className="flex gap-3 rounded-xl border border-danger/20 bg-danger/5 p-3 text-sm">
                  <Users className="mt-0.5 size-4 shrink-0 text-danger" aria-hidden="true" />
                  <p>
                    <span className="font-semibold">Below minimum daily coverage</span>
                    <span className="block text-xs text-muted">
                      {coverage.gaps.filter((g) => g.processId === null).length} day(s) with fewer than {brand.minDailyCoverage} people on duty
                    </span>
                  </p>
                </li>
              )}
              <li>
                <button type="button" className="text-xs font-semibold text-brand-600 hover:underline" onClick={() => onOpenTab('coverage')}>
                  View coverage gaps →
                </button>
              </li>
            </ul>
          )}
        </SectionCard>

        <SectionCard title="Pod ownership" description={pod ? `Pod ${pod.name}` : undefined}>
          {lead ? (
            <Link to={`${ROUTES.employees}/${lead.id}`} className="-mx-2 flex items-center gap-3 rounded-lg px-2 py-1.5 transition-colors hover:bg-surface-muted">
              <Avatar name={lead.name} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium">{lead.name}</span>
                <span className="flex items-center gap-1 text-xs text-muted">
                  <Crown className="size-3 text-amber-500" aria-hidden="true" /> Pod lead
                </span>
              </span>
            </Link>
          ) : (
            <p className="text-sm text-warning">This pod has no active lead.</p>
          )}
          <div className="mt-4 flex flex-wrap gap-1.5">
            {brand.processes.map((r) => (
              <span key={r.processId} className="inline-flex items-center gap-1 text-xs text-muted">
                <Workflow className="size-3" aria-hidden="true" />
                <ProcessBadge processId={r.processId} full />
              </span>
            ))}
          </div>
        </SectionCard>
      </div>
    </div>
  )
}

function MiniStat({ label, value, tone, onClick, children }: { label: string; value?: number | string; tone?: string; onClick: () => void; children?: ReactNode }) {
  return (
    <button type="button" onClick={onClick} className="card card-interactive p-4 text-left">
      <span className="block text-xs font-medium text-muted">{label}</span>
      {children ? <span className="mt-1.5 block">{children}</span> : <span className={cn('mt-0.5 block text-2xl font-semibold tabular-nums', tone)}>{value}</span>}
    </button>
  )
}
