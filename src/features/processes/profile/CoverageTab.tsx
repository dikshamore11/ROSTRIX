import { CircleCheck, Info } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { ReactNode } from 'react'
import { EmptyState } from '@/components/ui/EmptyState'
import { SectionCard } from '@/components/ui/SectionCard'
import { BrandLogo } from '@/features/brands/components/BrandLogo'
import { CoverageMeter } from '@/features/brands/components/CoverageMeter'
import { COVERAGE_WINDOW_DAYS } from '@/lib/brands'
import { ROUTES } from '@/lib/navigation'
import type { ProcessOverview } from '@/services/coverageService'
import type { Process } from '@/types/domain'
import { cn } from '@/utils/cn'
import { formatShortDate, parseIsoDate } from '@/utils/date'

interface Props {
  process: Process
  overview: ProcessOverview
}

export function CoverageTab({ process, overview }: Props) {
  const tracked = overview.links.filter((l) => l.tracked)
  if (tracked.length === 0) {
    return (
      <div className="card">
        <EmptyState
          icon={Info}
          title="Coverage isn't tracked"
          description={
            process.status === 'inactive'
              ? 'Inactive processes have no staffing requirement. Activate it to forecast coverage.'
              : overview.links.length === 0
                ? 'Assign this process to a brand to start forecasting coverage.'
                : 'Every brand running this process is paused.'
          }
        />
      </div>
    )
  }

  const days = tracked[0].brandCoverage.days.map((d) => d.date)
  const gaps = tracked
    .flatMap((l) => l.brandCoverage.gaps.filter((g) => g.processId === process.id).map((g) => ({ ...g, brand: l.brand })))
    .sort((a, b) => a.date.localeCompare(b.date) || b.shortfall - a.shortfall)
  const understaffed = tracked.filter((l) => l.coverage.health === 'understaffed').length
  const unstaffed = overview.unstaffedLinks.length

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Stat label={`Coverage · ${COVERAGE_WINDOW_DAYS} days`}>
          <CoverageMeter percent={overview.percent} compact />
        </Stat>
        <Stat label="Required employees" value={`${overview.requiredPerDay}/day`} hint={`across ${tracked.length} tracked brand${tracked.length === 1 ? '' : 's'}`} />
        <Stat label="Assigned employees" value={overview.assigned.length} hint={`${tracked.reduce((s, l) => s + l.coverage.recommended, 0)} recommended in total`} />
        <Stat label="Understaffed brands" value={understaffed} tone={understaffed ? 'text-danger' : 'text-success'} hint={`${overview.attentionLinks.length} need attention`} />
        <Stat label="Brands with no one" value={unstaffed} tone={unstaffed ? 'text-danger' : 'text-success'} hint="Nobody assigned" />
      </div>

      <SectionCard title="Daily coverage by brand" description="Available assigned staff vs minimum required for each operating day" bodyClassName="p-0">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] text-center text-xs">
            <thead>
              <tr className="border-b border-border bg-surface-muted/60 text-muted">
                <th scope="col" className="sticky left-0 bg-surface px-4 py-2 text-left font-medium">Brand</th>
                {days.map((iso) => {
                  const d = parseIsoDate(iso)
                  return (
                    <th key={iso} scope="col" className="px-1 py-2 font-medium">
                      <span className="block">{d.toLocaleDateString('en-IN', { weekday: 'narrow' })}</span>
                      <span className="block tabular-nums">{d.getDate()}</span>
                    </th>
                  )
                })}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {tracked.map((l) => (
                <tr key={l.brand.id}>
                  <th scope="row" className="sticky left-0 bg-surface px-4 py-2 text-left font-medium">
                    <Link to={`${ROUTES.brands}/${l.brand.id}?tab=coverage`} className="flex items-center gap-2 text-sm hover:text-brand-700">
                      <BrandLogo brand={l.brand} size="sm" />
                      <span className="truncate">{l.brand.name}</span>
                    </Link>
                  </th>
                  {l.brandCoverage.days.map((day) => {
                    const p = day.processes[l.index]
                    const title = `${formatShortDate(day.date)}${day.holiday ? ` · ${day.holiday}` : ''}: ${p.operating ? `${p.available} of ${p.required} available` : 'not operating'}`
                    return (
                      <td key={day.date} className="px-1 py-2">
                        <span
                          title={title}
                          className={cn(
                            'inline-grid h-8 w-9 place-items-center rounded-md font-semibold tabular-nums',
                            !p.operating
                              ? 'bg-surface-muted text-muted'
                              : p.available >= p.required
                                ? 'bg-emerald-50 text-emerald-700'
                                : p.available === 0
                                  ? 'bg-rose-100 text-rose-700'
                                  : 'bg-amber-50 text-amber-700',
                            day.holiday && 'ring-1 ring-violet-300',
                          )}
                        >
                          {p.operating ? `${p.available}/${p.required}` : '–'}
                        </span>
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="flex flex-wrap gap-x-4 gap-y-1 border-t border-border px-5 py-3 text-[11px] text-muted">
          <Legend className="bg-emerald-50 ring-emerald-200">Meets minimum</Legend>
          <Legend className="bg-amber-50 ring-amber-200">Short</Legend>
          <Legend className="bg-rose-100 ring-rose-200">Nobody available</Legend>
          <Legend className="bg-surface-muted ring-border">Not operating</Legend>
          <Legend className="ring-violet-300">Public holiday</Legend>
        </p>
      </SectionCard>

      <SectionCard title="Coverage gaps" description={`Days in the next ${COVERAGE_WINDOW_DAYS} where ${process.shortName} falls below its minimum`}>
        {gaps.length === 0 ? (
          <p className="flex items-center gap-2 text-sm text-muted">
            <CircleCheck className="size-4 text-success" aria-hidden="true" />
            No gaps — every operating day meets its minimum.
          </p>
        ) : (
          <ul className="divide-y divide-border">
            {gaps.map((g) => (
              <li key={`${g.brand.id}-${g.date}`} className="flex flex-wrap items-center gap-3 py-2.5 text-sm">
                <span className="w-24 font-medium tabular-nums">{formatShortDate(g.date)}</span>
                <BrandLogo brand={g.brand} size="sm" />
                <span className="min-w-0 flex-1 truncate">
                  {g.brand.name}
                  {g.holiday && <span className="text-xs text-muted"> · {g.holiday}</span>}
                </span>
                <span className="text-xs text-muted">
                  {g.available} of {g.required} available
                </span>
                <span className="font-semibold text-danger">−{g.shortfall}</span>
              </li>
            ))}
          </ul>
        )}
      </SectionCard>
    </div>
  )
}

function Stat({ label, value, hint, tone, children }: { label: string; value?: ReactNode; hint?: string; tone?: string; children?: ReactNode }) {
  return (
    <div className="card p-4">
      <p className="text-xs font-medium text-muted">{label}</p>
      {children ?? <p className={cn('mt-1 text-2xl font-semibold tracking-tight tabular-nums', tone)}>{value}</p>}
      {hint && <p className="mt-0.5 truncate text-[11px] text-muted">{hint}</p>}
    </div>
  )
}

function Legend({ className, children }: { className: string; children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className={cn('size-3 rounded ring-1', className)} aria-hidden="true" />
      {children}
    </span>
  )
}
