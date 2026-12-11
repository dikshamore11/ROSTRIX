import { CircleCheck, Info, UserPlus } from 'lucide-react'
import type { ReactNode } from 'react'
import { Bar, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Badge } from '@/components/ui/Badge'
import { EmptyState } from '@/components/ui/EmptyState'
import { SectionCard } from '@/components/ui/SectionCard'
import { axisTick, CHART_COLORS, tooltipContentStyle, tooltipLabelStyle } from '@/features/dashboard/chartTheme'
import { COVERAGE_TARGET, COVERAGE_WINDOW_DAYS } from '@/lib/brands'
import { findProcess } from '@/services/catalogService'
import { PROCESS_HEALTH, type BrandCoverage } from '@/services/coverageService'
import type { Brand } from '@/types/domain'
import { cn } from '@/utils/cn'
import { formatShortDate, parseIsoDate } from '@/utils/date'
import { CoverageMeter } from '../components/CoverageMeter'
import { ProcessBadge } from '../components/ProcessBadge'

interface Props {
  brand: Brand
  coverage: BrandCoverage
  onAssign: (processId?: string) => void
}

export function CoverageTab({ brand, coverage, onAssign }: Props) {
  if (!coverage.tracked) {
    return (
      <div className="card">
        <EmptyState icon={Info} title="Coverage isn't tracked for paused brands" description={`Set ${brand.name} to Active or Onboarding to forecast staffing again.`} />
      </div>
    )
  }

  const operatingDays = coverage.days.filter((d) => d.operating)
  const requiredPerDay = brand.processes.reduce((s, r) => s + r.minStaff, 0)
  const gapDays = new Set(coverage.gaps.map((g) => g.date)).size
  const chartData = coverage.days.map((d) => ({
    label: parseIsoDate(d.date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }),
    required: d.required,
    covered: d.filled,
    onDuty: d.onDuty,
  }))

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Stat label={`Coverage · ${COVERAGE_WINDOW_DAYS} days`}>
          <CoverageMeter percent={coverage.percent} compact />
        </Stat>
        <Stat label="Required staffing" value={`${requiredPerDay}/day`} hint={`${brand.minDailyCoverage} distinct people minimum`} />
        <Stat label="Assigned employees" value={coverage.assignedCount} hint={`${coverage.processes.reduce((s, p) => s + p.assigned.length, 0)} process seats`} />
        <Stat label="Operating days" value={operatingDays.length} hint={`of the next ${COVERAGE_WINDOW_DAYS}`} />
        <Stat label="Days with gaps" value={gapDays} tone={gapDays ? 'text-danger' : 'text-success'} hint={`${coverage.understaffed.length} process(es) flagged`} />
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <SectionCard title="Daily coverage" description="Required seats vs seats covered by available assigned staff" className="xl:col-span-2">
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={chartData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }} barGap={2}>
                <CartesianGrid vertical={false} stroke={CHART_COLORS.grid} />
                <XAxis dataKey="label" tick={axisTick} axisLine={false} tickLine={false} interval="preserveStartEnd" />
                <YAxis allowDecimals={false} tick={axisTick} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={tooltipContentStyle} labelStyle={tooltipLabelStyle} cursor={{ fill: 'rgba(99, 102, 241, 0.06)' }} />
                <Bar dataKey="required" name="Required seats" fill="#e2e8f0" radius={[4, 4, 0, 0]} maxBarSize={22} />
                <Bar dataKey="covered" name="Covered seats" fill={CHART_COLORS.brand} radius={[4, 4, 0, 0]} maxBarSize={22} />
                <Line dataKey="onDuty" name="People on duty" type="monotone" stroke={CHART_COLORS.success} strokeWidth={2} dot={{ r: 2.5 }} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-2 flex flex-wrap gap-4 text-xs text-muted">
            <LegendDot color="#e2e8f0" label="Required seats" />
            <LegendDot color={CHART_COLORS.brand} label="Covered seats" />
            <LegendDot color={CHART_COLORS.success} label="Distinct people on duty" />
          </div>
        </SectionCard>

        <SectionCard title="Understaffed processes" description={`Target ${COVERAGE_TARGET}% · recommended assumes 6-day weeks`}>
          {coverage.understaffed.length === 0 ? (
            <p className="flex items-center gap-2 text-sm font-medium text-success">
              <CircleCheck className="size-4" aria-hidden="true" /> All processes are adequately staffed.
            </p>
          ) : (
            <ul className="space-y-3">
              {coverage.understaffed.map((p) => {
                const need = Math.max(0, p.recommended - p.assigned.length)
                return (
                  <li key={p.processId} className="rounded-xl border border-border p-3">
                    <div className="flex items-center gap-2">
                      <ProcessBadge processId={p.processId} />
                      <span className="min-w-0 flex-1 truncate text-sm font-semibold">{findProcess(p.processId)?.name}</span>
                      <Badge tone={PROCESS_HEALTH[p.health].tone}>{PROCESS_HEALTH[p.health].label}</Badge>
                    </div>
                    <p className="mt-1.5 text-xs text-muted">
                      {p.assigned.length} assigned · {p.recommended} recommended · {p.gapDays} gap day{p.gapDays === 1 ? '' : 's'}
                    </p>
                    <p className="mt-1 text-xs">{need > 0 ? `Assign ${need} more employee${need > 1 ? 's' : ''} to cover every operating day.` : 'Headcount is sufficient; review leave and weekly offs on gap days.'}</p>
                    <button type="button" className="btn btn-secondary mt-2 h-8 text-xs" onClick={() => onAssign(p.processId)}>
                      <UserPlus className="size-3.5" /> Assign to {findProcess(p.processId)?.shortName}
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </SectionCard>
      </div>

      <SectionCard title="Coverage by process and day" description="Available / required. Hover a cell to see who is available." bodyClassName="p-0">
        <div className="relative overflow-x-auto">
          <table className="w-full min-w-[900px] border-separate border-spacing-0 text-center text-xs">
            <thead>
              <tr className="text-muted">
                <th scope="col" className="sticky left-0 z-10 border-b border-border bg-surface px-5 py-2 text-left font-medium">
                  Process
                </th>
                {coverage.days.map((d) => {
                  const date = parseIsoDate(d.date)
                  return (
                    <th key={d.date} scope="col" className={cn('border-b border-border px-1 py-2 font-medium', d.holiday && 'text-violet-600')} title={d.holiday}>
                      <span className="block">{date.toLocaleDateString('en-IN', { weekday: 'narrow' })}</span>
                      <span className="block text-foreground">{date.getDate()}</span>
                    </th>
                  )
                })}
              </tr>
            </thead>
            <tbody>
              {coverage.processes.map((p, i) => (
                <tr key={p.processId}>
                  <th scope="row" className="sticky left-0 z-10 border-b border-border bg-surface px-5 py-2 text-left font-medium whitespace-nowrap">
                    <span className="flex items-center gap-2">
                      <ProcessBadge processId={p.processId} />
                      <span className="text-muted">min {p.minStaff}</span>
                    </span>
                  </th>
                  {coverage.days.map((d) => {
                    const cell = d.processes[i]
                    const short = cell.operating && cell.available < cell.required
                    return (
                      <td key={d.date} className="border-b border-border px-1 py-1.5">
                        <span
                          className={cn(
                            'mx-auto grid h-8 w-11 place-items-center rounded-md font-semibold tabular-nums',
                            !cell.operating ? 'bg-surface-muted/60 text-muted/70' : short ? 'bg-danger/10 text-danger' : 'bg-success/10 text-success',
                          )}
                          title={cell.operating ? `${cell.available} available: ${p.assigned.filter((e) => cell.availableIds.includes(e.id)).map((e) => e.name).join(', ') || 'none'}` : 'Not operating'}
                        >
                          {cell.operating ? `${cell.available}/${cell.required}` : '—'}
                        </span>
                      </td>
                    )
                  })}
                </tr>
              ))}
              <tr>
                <th scope="row" className="sticky left-0 z-10 bg-surface px-5 py-2 text-left font-medium whitespace-nowrap">
                  People on duty <span className="text-muted">· min {brand.minDailyCoverage}</span>
                </th>
                {coverage.days.map((d) => (
                  <td key={d.date} className="px-1 py-1.5">
                    <span
                      className={cn(
                        'mx-auto grid h-8 w-11 place-items-center rounded-md font-semibold tabular-nums',
                        !d.operating ? 'bg-surface-muted/60 text-muted/70' : d.belowMinimum ? 'bg-danger/10 text-danger' : 'bg-brand-50 text-brand-700',
                      )}
                    >
                      {d.operating ? d.onDuty : '—'}
                    </span>
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      </SectionCard>

      <SectionCard title="Coverage gaps" description={`${coverage.gaps.length} gap${coverage.gaps.length === 1 ? '' : 's'} in the next ${COVERAGE_WINDOW_DAYS} days`} bodyClassName="p-0">
        {coverage.gaps.length === 0 ? (
          <p className="flex items-center gap-2 px-5 pb-5 text-sm font-medium text-success">
            <CircleCheck className="size-4" aria-hidden="true" /> No gaps — every operating day meets its minimums.
          </p>
        ) : (
          <div className="relative max-h-96 overflow-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="sticky top-0 bg-surface-muted text-xs text-muted">
                <tr>
                  <th scope="col" className="px-5 py-2.5 font-medium">Date</th>
                  <th scope="col" className="px-3 py-2.5 font-medium">Requirement</th>
                  <th scope="col" className="px-3 py-2.5 font-medium">Required</th>
                  <th scope="col" className="px-3 py-2.5 font-medium">Available</th>
                  <th scope="col" className="px-5 py-2.5 font-medium">Shortfall</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {coverage.gaps.map((g) => (
                  <tr key={`${g.date}-${g.processId ?? 'min'}`}>
                    <td className="px-5 py-2.5 whitespace-nowrap">
                      {parseIsoDate(g.date).toLocaleDateString('en-IN', { weekday: 'short' })}, {formatShortDate(g.date)}
                      {g.holiday && <span className="ml-1.5 text-xs text-violet-600">{g.holiday}</span>}
                    </td>
                    <td className="px-3 py-2.5">
                      {g.processId ? <ProcessBadge processId={g.processId} full /> : <span className="text-xs font-medium">Brand minimum daily coverage</span>}
                    </td>
                    <td className="px-3 py-2.5 tabular-nums">{g.required}</td>
                    <td className="px-3 py-2.5 tabular-nums">{g.available}</td>
                    <td className="px-5 py-2.5">
                      <Badge tone="danger">−{g.shortfall}</Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>

      <p className="flex items-start gap-2 text-xs text-muted">
        <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
        Forecast derived from each assigned employee’s weekly offs, approved leave and public holidays. Employees shared across brands count towards each brand until the roster engine allocates shifts.
      </p>
    </div>
  )
}

function Stat({ label, value, hint, tone, children }: { label: string; value?: number | string; hint?: string; tone?: string; children?: ReactNode }) {
  return (
    <div className="card p-4">
      <p className="text-xs font-medium text-muted">{label}</p>
      {children ? <div className="mt-1.5">{children}</div> : <p className={cn('mt-0.5 text-2xl font-semibold tabular-nums', tone)}>{value}</p>}
      {hint && <p className="mt-0.5 truncate text-[11px] text-muted">{hint}</p>}
    </div>
  )
}

function LegendDot({ color, label }: { color: string; label: string }) {
  return (
    <span className="flex items-center gap-1.5">
      <span className="size-2.5 rounded-sm" style={{ backgroundColor: color }} /> {label}
    </span>
  )
}
