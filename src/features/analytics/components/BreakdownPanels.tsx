import { CircleCheck, Clock, PieChart as PieIcon, ShieldAlert, TriangleAlert, UserX } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts'
import { Badge } from '@/components/ui/Badge'
import { EmptyState } from '@/components/ui/EmptyState'
import { SectionCard } from '@/components/ui/SectionCard'
import { Tabs } from '@/components/ui/Tabs'
import { tooltipContentStyle } from '@/features/dashboard/chartTheme'
import { ROUTES } from '@/lib/navigation'
import type { CoverageAnalytics, Distribution, LeaveAnalytics, Slice } from '@/services/analyticsService'
import { cn } from '@/utils/cn'
import { CoverageBars } from './AttendanceCharts'

/* ------------------------------ Distribution ------------------------------ */

type DistributionTab = 'byPod' | 'byBrand' | 'byProcess' | 'byShift'
const DIST_TABS: ReadonlyArray<{ id: DistributionTab; label: string }> = [
  { id: 'byPod', label: 'Pods' },
  { id: 'byBrand', label: 'Brands' },
  { id: 'byProcess', label: 'Processes' },
  { id: 'byShift', label: 'Shifts' },
]

function Donut({ data, total, caption }: { data: Slice[]; total: number; caption: string }) {
  return (
    <div className="relative mx-auto size-48 shrink-0">
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie data={data} dataKey="value" nameKey="name" innerRadius="62%" outerRadius="100%" paddingAngle={2} stroke="none" isAnimationActive>
            {data.map((s) => (
              <Cell key={s.id} fill={s.color} />
            ))}
          </Pie>
          <Tooltip contentStyle={tooltipContentStyle} />
        </PieChart>
      </ResponsiveContainer>
      <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">
        <div>
          <p className="text-2xl font-semibold tabular-nums">{total}</p>
          <p className="text-[11px] text-muted">{caption}</p>
        </div>
      </div>
    </div>
  )
}

function SliceList({ data, unit }: { data: Slice[]; unit: string }) {
  const max = Math.max(1, ...data.map((d) => d.value))
  return (
    <ul className="min-w-0 flex-1 space-y-2.5">
      {data.slice(0, 8).map((s) => (
        <li key={s.id}>
          <div className="flex items-center justify-between gap-3 text-sm">
            <span className="flex min-w-0 items-center gap-2">
              <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: s.color }} aria-hidden="true" />
              <span className="truncate">{s.name}</span>
            </span>
            <span className="shrink-0 font-semibold tabular-nums">
              {s.value} <span className="text-xs font-normal text-muted">{unit}</span>
            </span>
          </div>
          <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-surface-muted" aria-hidden="true">
            <div className="h-full rounded-full transition-[width] duration-500" style={{ width: `${(s.value / max) * 100}%`, backgroundColor: s.color }} />
          </div>
        </li>
      ))}
      {data.length > 8 && <li className="text-xs text-muted">+{data.length - 8} more</li>}
    </ul>
  )
}

export function DistributionPanel({ data, headcount }: { data: Distribution; headcount: number }) {
  const [tab, setTab] = useState<DistributionTab>('byPod')
  const slices = data[tab]
  const note = tab === 'byBrand' ? 'People can be mapped to several brands.' : tab === 'byProcess' ? 'Counts people trained on each process.' : null
  return (
    <SectionCard title="Workforce distribution" description="Active and on-leave employees in the current filters">
      <Tabs tabs={DIST_TABS.map((t) => ({ ...t, count: data[t.id].length }))} value={tab} onChange={setTab} label="Distribution by" idPrefix="dist" />
      <div id={`dist-panel-${tab}`} role="tabpanel" aria-labelledby={`dist-tab-${tab}`} className="pt-5">
        {slices.length === 0 ? (
          <EmptyState icon={PieIcon} title="Nothing to show" description="No employees match these filters." />
        ) : (
          <div className="flex flex-col items-center gap-6 sm:flex-row">
            <Donut data={slices} total={headcount} caption="employees" />
            <SliceList data={slices} unit="people" />
          </div>
        )}
        {note && slices.length > 0 && <p className="mt-4 text-xs text-muted">{note}</p>}
      </div>
    </SectionCard>
  )
}

/* -------------------------------- Coverage -------------------------------- */

const HEALTH_BADGE = {
  unstaffed: { tone: 'danger', label: 'Unstaffed' },
  understaffed: { tone: 'danger', label: 'Understaffed' },
  at_risk: { tone: 'warning', label: 'At risk' },
  healthy: { tone: 'success', label: 'Healthy' },
} as const

export function CoveragePanel({ data }: { data: CoverageAnalytics }) {
  const onTarget = data.brands.filter((b) => b.onTarget).length
  return (
    <SectionCard
      title="Staffing coverage"
      description={`Next 14 days forecast · target ${data.target}%`}
      action={
        <div className="text-right">
          <p className={cn('text-xl font-semibold tabular-nums', data.average !== null && data.average < data.target && 'text-amber-600')}>
            {data.average === null ? '—' : `${Math.round(data.average)}%`}
          </p>
          <p className="text-[11px] text-muted">
            {onTarget}/{data.brands.length} brands on target
          </p>
        </div>
      }
    >
      {data.brands.length === 0 ? (
        <EmptyState icon={ShieldAlert} title="No tracked brands" description="Active brands in these filters will appear here." />
      ) : (
        <div className="grid gap-6 xl:grid-cols-2">
          <CoverageBars data={data.brands} target={data.target} />
          <div className="min-w-0">
            <p className="mb-2 flex items-center justify-between text-xs font-semibold tracking-wide text-muted uppercase">
              Understaffed processes
              <span className="font-normal normal-case">
                {data.understaffed.length} of {data.trackedProcesses}
              </span>
            </p>
            {data.understaffed.length === 0 ? (
              <p className="flex items-center gap-2 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-700">
                <CircleCheck className="size-4" aria-hidden="true" />
                Every process meets its staffing requirement.
              </p>
            ) : (
              <ul className="max-h-80 divide-y divide-border overflow-y-auto pr-1">
                {data.understaffed.map((p) => (
                  <li key={`${p.brandId}:${p.processId}`}>
                    <Link to={`${ROUTES.brands}/${p.brandId}`} className="flex items-center justify-between gap-3 rounded-lg px-2 py-2.5 transition-colors hover:bg-surface-muted">
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium">{p.processName}</span>
                        <span className="block truncate text-xs text-muted">
                          {p.brandName} · {p.assigned}/{p.recommended} staffed{p.gapDays ? ` · ${p.gapDays} gap day${p.gapDays === 1 ? '' : 's'}` : ''}
                        </span>
                      </span>
                      <Badge tone={HEALTH_BADGE[p.health].tone} dot>
                        {p.percent === null ? HEALTH_BADGE[p.health].label : `${Math.round(p.percent)}%`}
                      </Badge>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </SectionCard>
  )
}

/* ---------------------------------- Leave --------------------------------- */

export function LeavePanel({ data }: { data: LeaveAnalytics }) {
  const stats = [
    { label: 'Approved', value: data.approved, icon: CircleCheck, className: 'bg-emerald-50 text-emerald-700' },
    { label: 'Pending', value: data.pending, icon: Clock, className: 'bg-amber-50 text-amber-700' },
    { label: 'Rejected', value: data.rejected, icon: UserX, className: 'bg-rose-50 text-rose-700' },
  ]
  return (
    <SectionCard
      title="Leave statistics"
      description={`${data.requests} request${data.requests === 1 ? '' : 's'} overlapping the range`}
      action={
        <Link to={ROUTES.leaves} className="btn btn-ghost h-8 text-xs">
          Open leave
        </Link>
      }
    >
      <div className="grid grid-cols-3 gap-2">
        {stats.map(({ label, value, icon: Icon, className }) => (
          <div key={label} className={cn('rounded-xl p-3', className)}>
            <Icon className="size-4" aria-hidden="true" />
            <p className="mt-2 text-xl font-semibold tabular-nums">{value}</p>
            <p className="text-xs">{label}</p>
          </div>
        ))}
      </div>
      <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
        <div className="rounded-xl border border-border p-3">
          <dt className="text-xs text-muted">Approved working days</dt>
          <dd className="mt-1 text-lg font-semibold tabular-nums">{data.approvedDays}</dd>
        </div>
        <div className="rounded-xl border border-border p-3">
          <dt className="text-xs text-muted">Avg. decision time</dt>
          <dd className="mt-1 text-lg font-semibold tabular-nums">
            {data.avgDecisionHours === null ? '—' : data.avgDecisionHours < 48 ? `${data.avgDecisionHours} h` : `${Math.round(data.avgDecisionHours / 24)} d`}
          </dd>
        </div>
      </dl>
      {data.byType.length === 0 ? (
        <p className="mt-4 flex items-center gap-2 text-sm text-muted">
          <TriangleAlert className="size-4" aria-hidden="true" />
          No approved leave in this range.
        </p>
      ) : (
        <div className="mt-5 flex flex-col items-center gap-5 sm:flex-row">
          <Donut data={data.byType} total={data.approvedDays} caption="leave days" />
          <SliceList data={data.byType} unit="days" />
        </div>
      )}
      {data.topEmployees.length > 0 && (
        <div className="mt-5 border-t border-border pt-4">
          <p className="mb-2 text-xs font-semibold tracking-wide text-muted uppercase">Most leave days</p>
          <ol className="space-y-1.5 text-sm">
            {data.topEmployees.map((e, i) => (
              <li key={e.id} className="flex items-center justify-between gap-3">
                <Link to={`${ROUTES.employees}/${e.id}`} className="truncate hover:text-brand-700">
                  <span className="mr-2 text-xs text-muted tabular-nums">{i + 1}.</span>
                  {e.name}
                </Link>
                <span className="tabular-nums">{e.days} d</span>
              </li>
            ))}
          </ol>
        </div>
      )}
    </SectionCard>
  )
}
