import { CalendarCog, PencilLine } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Badge } from '@/components/ui/Badge'
import { EmptyState } from '@/components/ui/EmptyState'
import { SectionCard } from '@/components/ui/SectionCard'
import { BrandLogo } from '@/features/brands/components/BrandLogo'
import { describeSchedule, HOLIDAY_POLICY } from '@/lib/brands'
import { ROUTES } from '@/lib/navigation'
import { WEEKDAYS } from '@/lib/workforce'
import type { ProcessOverview } from '@/services/coverageService'
import type { Brand, Process } from '@/types/domain'
import { cn } from '@/utils/cn'

interface Props {
  process: Process
  overview: ProcessOverview
  onEditRule: (brand: Brand) => void
}

export function OperatingRulesTab({ process, overview, onEditRule }: Props) {
  if (overview.links.length === 0) {
    return (
      <div className="card">
        <EmptyState icon={CalendarCog} title="No operating rules yet" description="Operating rules are set per brand. Assign a brand to configure one." />
      </div>
    )
  }

  const totals = WEEKDAYS.map((d) => overview.links.filter((l) => l.tracked && l.coverage.schedule.days.includes(d.id)).reduce((s, l) => s + l.coverage.minStaff, 0))

  return (
    <div className="space-y-6">
      <SectionCard title="Weekly staffing requirement" description={`Minimum ${process.shortName} staff required per weekday, per brand`} bodyClassName="p-0">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-center text-sm">
            <thead>
              <tr className="border-b border-border bg-surface-muted/60 text-xs text-muted">
                <th scope="col" className="px-5 py-2.5 text-left font-medium">Brand</th>
                {WEEKDAYS.map((d) => (
                  <th key={d.id} scope="col" className="px-2 py-2.5 font-medium">
                    {d.short}
                  </th>
                ))}
                <th scope="col" className="px-3 py-2.5 font-medium">Holidays</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {overview.links.map((l) => (
                <tr key={l.brand.id} className={cn(!l.tracked && 'opacity-60')}>
                  <th scope="row" className="px-5 py-2.5 text-left font-medium">
                    <span className="flex items-center gap-2">
                      <BrandLogo brand={l.brand} size="sm" />
                      <span className="truncate">{l.brand.name}</span>
                    </span>
                  </th>
                  {WEEKDAYS.map((d) => {
                    const on = l.coverage.schedule.days.includes(d.id)
                    return (
                      <td key={d.id} className="px-2 py-2.5">
                        <span className={cn('inline-grid size-8 place-items-center rounded-lg text-xs font-semibold tabular-nums', on ? 'bg-brand-50 text-brand-700' : 'bg-surface-muted text-muted')}>
                          {on ? l.coverage.minStaff : 'Off'}
                        </span>
                      </td>
                    )
                  })}
                  <td className="px-3 py-2.5 text-xs">{l.coverage.schedule.holidayPolicy === 'open' ? 'Open' : 'Closed'}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t border-border bg-surface-muted/40 font-semibold">
                <th scope="row" className="px-5 py-2.5 text-left text-xs">
                  Total required <span className="font-normal text-muted">(tracked brands)</span>
                </th>
                {totals.map((t, i) => (
                  <td key={WEEKDAYS[i].id} className="px-2 py-2.5 tabular-nums">
                    {t}
                  </td>
                ))}
                <td />
              </tr>
            </tfoot>
          </table>
        </div>
      </SectionCard>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 2xl:grid-cols-3">
        {overview.links.map((l) => (
          <section key={l.brand.id} className="card p-4" aria-label={`${l.brand.name} rule`}>
            <header className="flex items-center gap-3">
              <BrandLogo brand={l.brand} size="sm" />
              <div className="min-w-0 flex-1">
                <Link to={`${ROUTES.brands}/${l.brand.id}?tab=rules`} className="block truncate text-sm font-semibold hover:text-brand-700">
                  {l.brand.name}
                </Link>
                <Badge tone={l.coverage.inherited ? 'neutral' : 'brand'}>{l.coverage.inherited ? 'Follows brand calendar' : 'Process-specific calendar'}</Badge>
              </div>
              <button type="button" className="btn btn-secondary h-8 px-2.5 text-xs" onClick={() => onEditRule(l.brand)} aria-label={`Edit ${l.brand.name} rule`}>
                <PencilLine className="size-3.5" /> Edit
              </button>
            </header>
            <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
              <div>
                <dt className="text-xs text-muted">Calendar</dt>
                <dd className="font-medium">{describeSchedule(l.coverage.schedule)}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted">Holidays</dt>
                <dd className="font-medium">{HOLIDAY_POLICY[l.coverage.schedule.holidayPolicy].label}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted">Minimum staff</dt>
                <dd className="font-medium">{l.coverage.minStaff} per operating day</dd>
              </div>
              <div>
                <dt className="text-xs text-muted">Recommended headcount</dt>
                <dd className="font-medium">{l.coverage.recommended} people</dd>
              </div>
            </dl>
          </section>
        ))}
      </div>
    </div>
  )
}
