import { CircleCheck, Gauge, TriangleExclamationPoint } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { EmptyState } from '@/components/ui/EmptyState'
import { Select } from '@/components/ui/Select'
import { Tooltip } from '@/components/ui/Tooltip'
import { BrandLogo } from '@/features/brands/components/BrandLogo'
import { COVERAGE_TARGET, coverageTone } from '@/lib/brands'
import { useIsMobile } from '@/hooks/useMediaQuery'
import { ROUTES } from '@/lib/navigation'
import { findProcess } from '@/services/catalogService'
import type { Pod } from '@/types/domain'
import { cn } from '@/utils/cn'
import { formatShortDate } from '@/utils/date'
import type { RosterModel } from '../model'

interface Props {
  model: RosterModel
  pods: Pod[]
  brandFilter: string
  processFilter: string
  podFilter: string
  onDay: (date: string) => void
}

const barTone = (percent: number) => (percent >= COVERAGE_TARGET ? 'bg-success' : percent >= COVERAGE_TARGET - 10 ? 'bg-warning' : 'bg-danger')

/** Required vs assigned for every brand-process combination, with a day-by-day heat strip. */
export function CoveragePanel({ model, pods, brandFilter, processFilter, podFilter, onDay }: Props) {
  const isMobile = useIsMobile()
  const [onlyShort, setOnlyShort] = useState(false)
  const [sort, setSort] = useState<'coverage' | 'shortage' | 'brand'>('coverage')

  const rows = model.coverage.processes
    .filter(
      (p) => (!brandFilter || p.brand.id === brandFilter) && (!processFilter || p.processId === processFilter) && (!podFilter || p.brand.podId === podFilter),
    )
    .filter((p) => !onlyShort || p.shortage > 0)
    .sort((a, b) =>
      sort === 'brand'
        ? a.brand.name.localeCompare(b.brand.name)
        : sort === 'shortage'
          ? b.shortage - a.shortage
          : (a.percent ?? 101) - (b.percent ?? 101) || b.shortage - a.shortage,
    )

  const totals = model.coverage
  const understaffedDays = [...totals.byDate.values()].filter((d) => d.shortage > 0).length
  const podName = (id: string) => pods.find((p) => p.id === id)?.name

  return (
    <section className="card overflow-hidden">
      <div className="grid grid-cols-2 gap-px border-b border-border bg-border sm:grid-cols-4">
        {[
          {
            label: 'Overall coverage',
            value: totals.percent === null ? '—' : `${totals.percent}%`,
            tone: totals.percent === null ? '' : coverageTone(totals.percent),
          },
          { label: 'Required shift-slots', value: totals.required, tone: '' },
          {
            label: 'Staffing shortage',
            value: totals.shortage,
            tone: totals.shortage ? 'text-danger' : 'text-success',
            hint: `${understaffedDays} understaffed day${understaffedDays === 1 ? '' : 's'}`,
          },
          { label: 'Staffing surplus', value: totals.surplus, tone: totals.surplus ? 'text-sky-600' : '', hint: 'Assigned above minimum' },
        ].map((s) => (
          <div key={s.label} className="bg-surface p-4">
            <p className="text-xs font-medium text-muted">{s.label}</p>
            <p className={cn('mt-1 text-2xl font-semibold tabular-nums', s.tone)}>{s.value}</p>
            {s.hint && <p className="text-[11px] text-muted">{s.hint}</p>}
          </div>
        ))}
      </div>

      <div className="flex flex-col gap-3 border-b border-border p-4 sm:flex-row sm:items-center sm:justify-between print:hidden">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-[11px] text-muted">
          {[
            ['bg-success', 'Covered'],
            ['bg-amber-400', 'Short'],
            ['bg-danger', 'Nobody assigned'],
            ['bg-sky-400', 'Surplus'],
            ['bg-slate-100 dark:bg-slate-800', 'Not operating'],
          ].map(([c, l]) => (
            <span key={l} className="inline-flex items-center gap-1.5">
              <span className={cn('h-3 w-2 rounded-[2px]', c)} aria-hidden="true" />
              {l}
            </span>
          ))}
        </div>
        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto sm:flex-nowrap">
          <label className="flex min-h-11 items-center gap-2 text-sm whitespace-nowrap sm:min-h-0">
            <input type="checkbox" className="size-5 accent-brand-600 sm:size-4" checked={onlyShort} onChange={(e) => setOnlyShort(e.target.checked)} />
            Understaffed only
          </label>
          <Select value={sort} onChange={(e) => setSort(e.target.value as typeof sort)} aria-label="Sort coverage" wrapperClassName="w-full sm:w-auto" className="h-11 w-full sm:h-9 sm:w-52">
            <option value="coverage">Lowest coverage first</option>
            <option value="shortage">Largest shortage first</option>
            <option value="brand">Brand A–Z</option>
          </Select>
        </div>
      </div>

      {rows.length === 0 ? (
        <EmptyState
          icon={onlyShort ? CircleCheck : Gauge}
          title={onlyShort ? 'No understaffed processes' : 'No brand processes to track'}
          description={onlyShort ? 'Every operating day meets its minimum staffing.' : 'Adjust the filters, or add processes to active brands.'}
        />
      ) : isMobile ? (
        <ul className="divide-y divide-border">
          {rows.map((p) => (
            <li key={p.key} className={cn('space-y-2 p-4', p.shortage > 0 && 'bg-rose-50/40')}>
              <div className="flex items-center gap-3">
                <BrandLogo brand={p.brand} size="sm" />
                <div className="min-w-0 flex-1">
                  <Link to={`${ROUTES.brands}/${p.brand.id}`} className="block truncate text-sm font-semibold">
                    {p.brand.name}
                  </Link>
                  <p className="truncate text-xs text-muted">{findProcess(p.processId)?.name ?? p.processId}</p>
                </div>
                <span className={cn('text-base font-semibold tabular-nums', p.percent === null ? 'text-muted' : coverageTone(p.percent))}>
                  {p.percent === null ? '—' : `${p.percent}%`}
                </span>
              </div>
              <p className="text-xs text-muted tabular-nums">
                {p.minStaff}/day · {p.assigned} of {p.required} assigned
                {p.shortage ? (
                  <span className="font-semibold text-danger">
                    {' '}
                    · short {p.shortage} ({p.understaffedDays} days)
                  </span>
                ) : null}
                {p.surplus ? <span className="text-sky-600"> · +{p.surplus}</span> : null}
              </p>
              <div className="flex gap-[2px]">
                {model.days.map((d) => {
                  const slot = p.days.get(d.iso)
                  return (
                    <button
                      key={d.iso}
                      type="button"
                      onClick={() => onDay(d.iso)}
                      aria-label={`${d.iso}: ${slot ? `${slot.assigned} of ${slot.required}` : 'not operating'}`}
                      className={cn(
                        'h-7 min-w-0 flex-1 rounded-[2px]',
                        !slot
                          ? 'bg-slate-100'
                          : slot.assigned === 0
                            ? 'bg-danger'
                            : slot.shortage > 0
                              ? 'bg-amber-400'
                              : slot.surplus > 0
                                ? 'bg-sky-400'
                                : 'bg-success',
                      )}
                    />
                  )
                })}
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <div className="relative overflow-x-auto">
          <table className="w-full min-w-[1100px] text-sm">
            <thead>
              <tr className="border-b border-border bg-surface-muted/60 text-left text-xs font-semibold text-muted">
                <th className="px-4 py-3">Brand · process</th>
                <th className="px-3 py-3 text-right">Req./day</th>
                <th className="px-3 py-3 text-right">Assigned</th>
                <th className="px-3 py-3 text-right">Shortage</th>
                <th className="px-3 py-3 text-right">Surplus</th>
                <th className="w-36 px-3 py-3">Coverage</th>
                <th className="px-3 py-3">Day by day</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {rows.map((p) => {
                const process = findProcess(p.processId)
                const short = p.shortage > 0
                return (
                  <tr key={p.key} className={cn('transition-colors hover:bg-surface-muted/50', short && 'bg-rose-50/40 dark:bg-rose-950/10')}>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <BrandLogo brand={p.brand} size="sm" />
                        <div className="min-w-0">
                          <Link to={`${ROUTES.brands}/${p.brand.id}`} className="block truncate font-medium hover:text-brand-700 hover:underline">
                            {p.brand.name}
                          </Link>
                          <p className="truncate text-xs text-muted">
                            {process?.name ?? p.processId}
                            {podName(p.brand.podId) ? ` · Pod ${podName(p.brand.podId)}` : ''}
                          </p>
                        </div>
                        {short && <TriangleExclamationPoint className="size-4 shrink-0 text-danger" aria-label="Understaffed" />}
                      </div>
                    </td>
                    <td className="px-3 py-3 text-right tabular-nums">
                      {p.minStaff}
                      <p className="text-[11px] text-muted">{p.operatingDays} days</p>
                    </td>
                    <td className="px-3 py-3 text-right tabular-nums">
                      {p.assigned}
                      <p className="text-[11px] text-muted">of {p.required}</p>
                    </td>
                    <td className={cn('px-3 py-3 text-right font-semibold tabular-nums', short ? 'text-danger' : 'text-muted')}>
                      {p.shortage}
                      <p className="text-[11px] font-normal text-muted">
                        {p.understaffedDays} day{p.understaffedDays === 1 ? '' : 's'}
                      </p>
                    </td>
                    <td className={cn('px-3 py-3 text-right tabular-nums', p.surplus ? 'text-sky-600' : 'text-muted')}>{p.surplus}</td>
                    <td className="px-3 py-3">
                      {p.percent === null ? (
                        <span className="text-xs text-muted">No operating days</span>
                      ) : (
                        <div>
                          <span className={cn('text-sm font-semibold tabular-nums', coverageTone(p.percent))}>{p.percent}%</span>
                          <div className="relative mt-1 h-1.5 overflow-hidden rounded-full bg-surface-muted">
                            <div className={cn('h-full rounded-full', barTone(p.percent))} style={{ width: `${Math.min(100, p.percent)}%` }} />
                            <span className="absolute inset-y-0 w-px bg-slate-400/70" style={{ left: `${COVERAGE_TARGET}%` }} aria-hidden="true" />
                          </div>
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-3">
                      <div className="flex gap-[2px]">
                        {model.days.map((d) => {
                          const slot = p.days.get(d.iso)
                          const tone = !slot
                            ? 'bg-slate-100 dark:bg-slate-800'
                            : slot.assigned === 0
                              ? 'bg-danger'
                              : slot.shortage > 0
                                ? 'bg-amber-400'
                                : slot.surplus > 0
                                  ? 'bg-sky-400'
                                  : 'bg-success'
                          return (
                            <Tooltip
                              key={d.iso}
                              content={
                                <span>
                                  <span className="font-semibold">
                                    {d.weekday} {formatShortDate(d.iso)}
                                  </span>
                                  {d.holiday && <span className="text-rose-300"> · {d.holiday}</span>}
                                  <br />
                                  {slot
                                    ? `${slot.assigned} assigned / ${slot.required} required${slot.shortage ? ` · short ${slot.shortage}` : slot.surplus ? ` · +${slot.surplus}` : ''}`
                                    : 'Not operating'}
                                </span>
                              }
                            >
                              <button
                                type="button"
                                onClick={() => onDay(d.iso)}
                                aria-label={`${d.iso}: ${slot ? `${slot.assigned} of ${slot.required}` : 'not operating'}`}
                                className={cn('h-6 w-2 rounded-[2px] transition-transform hover:scale-y-125', tone)}
                              />
                            </Tooltip>
                          )
                        })}
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
