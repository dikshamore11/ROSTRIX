import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  LoaderCircle,
  RefreshCw,
  SlidersHorizontal,
  Sparkles,
  TriangleExclamationPoint,
} from 'lucide-react'
import type { ReactNode } from 'react'
import { Select } from '@/components/ui/Select'
import { ToggleChips } from '@/features/employees/form/ToggleChips'
import { monthKeyOf, parseMonthKey, shiftMonthKey } from '@/lib/roster'
import type { GeneratorConfig, GeneratorOptions, Preflight } from '@/services/rosterGenerator'
import type { Brand, Pod, Process } from '@/types/domain'
import { cn } from '@/utils/cn'

interface Props {
  config: GeneratorConfig
  onChange: (patch: Partial<GeneratorConfig>) => void
  onMonth: (month: string) => void
  pods: Pod[]
  brands: Brand[]
  processes: Process[]
  preflight: Preflight
  hasDraft: boolean
  busy: boolean
  onGenerate: () => void
  /** Collapsed to a one-line summary (used once a draft exists). */
  collapsed?: boolean
  onToggle?: () => void
  scopeLabel: string
}

const MONTHS = Array.from({ length: 12 }, (_, i) => new Date(2000, i, 1).toLocaleDateString('en-IN', { month: 'long' }))

const OPTIONS: Array<{ key: keyof GeneratorOptions; label: string; hint: string }> = [
  {
    key: 'keepManual',
    label: 'Keep manual assignments',
    hint: 'Shifts set by hand (published or edited in this draft) stay fixed; the generator plans around them.',
  },
  { key: 'allowCrossPod', label: 'Allow cross-pod support', hint: 'People mapped to another pod’s brand may be scheduled there, ranked below home-pod staff.' },
  {
    key: 'useSpareCapacity',
    label: 'Use spare capacity as buffer staff',
    hint: 'After every minimum is met, free mapped people are added to the least-covered processes.',
  },
]

function ScopeGroup({ title, hint, count, onClear, children }: { title: string; hint: string; count: number; onClear: () => void; children: ReactNode }) {
  return (
    <fieldset className="min-w-0">
      <div className="mb-2 flex items-center justify-between gap-2">
        <legend className="text-sm font-semibold">
          {title} <span className="font-normal text-muted">· {count ? `${count} selected` : hint}</span>
        </legend>
        {count > 0 && (
          <button type="button" className="text-xs font-medium text-brand-600 hover:underline" onClick={onClear}>
            Select all
          </button>
        )}
      </div>
      {children}
    </fieldset>
  )
}

function Switch({ checked, onChange, label, hint }: { checked: boolean; onChange: (v: boolean) => void; label: string; hint: string }) {
  return (
    <label className="flex cursor-pointer items-start gap-3 rounded-xl p-2 hover:bg-surface-muted/60">
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={() => onChange(!checked)}
        className={cn('relative mt-0.5 h-6 w-11 shrink-0 rounded-full transition-colors', checked ? 'bg-brand-600' : 'bg-slate-300')}
      >
        <span className={cn('absolute top-0.5 left-0.5 size-5 rounded-full bg-white shadow transition-transform', checked && 'translate-x-5')} />
      </button>
      <span className="min-w-0">
        <span className="block text-sm font-medium">{label}</span>
        <span className="block text-xs text-muted">{hint}</span>
      </span>
    </label>
  )
}

/** Month, scope (pods / brands / processes), options, readiness and the generate action. */
export function GeneratorSettings({
  config,
  onChange,
  onMonth,
  pods,
  brands,
  processes,
  preflight,
  hasDraft,
  busy,
  onGenerate,
  collapsed = false,
  onToggle,
  scopeLabel,
}: Props) {
  const { year, month: m } = parseMonthKey(config.month)
  const thisYear = new Date().getFullYear()
  const years = Array.from({ length: 5 }, (_, i) => thisYear - 2 + i)
  if (!years.includes(year)) years.push(year)

  const podName = new Map(pods.map((p) => [p.id, p.name]))
  const brandOptions = brands
    .filter((b) => b.status !== 'paused' && (config.podIds.length === 0 || config.podIds.includes(b.podId)))
    .map((b) => ({
      value: b.id,
      label: b.name,
      hint: `${podName.get(b.podId) ?? 'No pod'} · ${b.processes.length} process${b.processes.length === 1 ? '' : 'es'}`,
    }))
  const pausedCount = brands.filter((b) => b.status === 'paused').length
  const scopedBrands = brands.filter((b) => brandOptions.some((o) => o.value === b.id) && (config.brandIds.length === 0 || config.brandIds.includes(b.id)))
  const processOptions = processes
    .filter((p) => p.status === 'active' && scopedBrands.some((b) => b.processes.some((r) => r.processId === p.id)))
    .map((p) => {
      const n = scopedBrands.filter((b) => b.processes.some((r) => r.processId === p.id)).length
      return { value: p.id, label: p.name, hint: `${p.shortName} · ${n} brand${n === 1 ? '' : 's'}` }
    })
  const podOptions = pods
    .filter((p) => p.status === 'active')
    .map((p) => {
      const n = brands.filter((b) => b.podId === p.id && b.status !== 'paused').length
      return { value: p.id, label: p.name, hint: `${p.code} · ${n} brand${n === 1 ? '' : 's'}` }
    })

  const generateButton = (className: string) => (
    <button
      type="button"
      onClick={onGenerate}
      disabled={preflight.errors.length > 0 || busy}
      className={cn(
        'btn btn-primary rounded-xl bg-linear-to-r from-brand-600 to-violet-600 shadow-lg shadow-brand-600/25 hover:from-brand-700 hover:to-violet-700',
        className,
      )}
    >
      {busy ? <LoaderCircle className="size-5 animate-spin" /> : hasDraft ? <RefreshCw className="size-5" /> : <Sparkles className="size-5" />}
      {busy ? 'Generating…' : hasDraft ? 'Regenerate roster' : 'Generate Intelligent Roster'}
    </button>
  )
  const activeOptions = OPTIONS.filter((o) => config[o.key]).map((o) => o.label)

  const capacity = preflight.required > 0 ? Math.min(100, Math.round((preflight.availableDays / preflight.required) * 100)) : 0

  return (
    <section className="card overflow-hidden" aria-labelledby="generator-settings-title">
      <div className="flex flex-col gap-3 border-b border-border p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <div className="flex items-center gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-linear-to-br from-brand-500 to-violet-600 text-white shadow-md shadow-brand-600/20">
            <SlidersHorizontal className="size-5" aria-hidden="true" />
          </span>
          <div>
            <h2 id="generator-settings-title" className="font-semibold">
              Generation settings
            </h2>
            <p className="text-xs text-muted">Choose the month and what to schedule. Leave a group empty to include everything.</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {onToggle && (
            <button
              type="button"
              className="btn btn-ghost order-last min-h-11 w-full sm:order-first sm:min-h-9 sm:w-auto"
              onClick={onToggle}
              aria-expanded={!collapsed}
            >
              <ChevronDown className={cn('size-4 transition-transform', !collapsed && 'rotate-180')} />
              {collapsed ? 'Edit settings' : 'Hide settings'}
            </button>
          )}
          <button
            type="button"
            className="btn btn-secondary size-11 shrink-0 px-0 sm:size-9"
            onClick={() => onMonth(shiftMonthKey(config.month, -1))}
            aria-label="Previous month"
          >
            <ChevronLeft className="size-4" />
          </button>
          <Select
            value={String(m)}
            onChange={(e) => onMonth(monthKeyOf(year, Number(e.target.value)))}
            aria-label="Month"
            className="h-11 font-medium sm:h-9 sm:w-36"
            wrapperClassName="min-w-0 flex-1 sm:flex-none"
          >
            {MONTHS.map((label, i) => (
              <option key={label} value={i}>
                {label}
              </option>
            ))}
          </Select>
          <Select
            value={String(year)}
            onChange={(e) => onMonth(monthKeyOf(Number(e.target.value), m))}
            aria-label="Year"
            className="h-11 font-medium sm:h-9 sm:w-24"
          >
            {years.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </Select>
          <button
            type="button"
            className="btn btn-secondary size-11 shrink-0 px-0 sm:size-9"
            onClick={() => onMonth(shiftMonthKey(config.month, 1))}
            aria-label="Next month"
          >
            <ChevronRight className="size-4" />
          </button>
        </div>
      </div>

      {collapsed ? (
        <div className="flex flex-col gap-3 p-4 sm:p-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0 text-sm">
            <p className="font-medium">{scopeLabel}</p>
            <p className="mt-0.5 text-xs text-muted">
              {preflight.brandProcesses} brand processes · {preflight.required} shift-slots · {preflight.candidates.length} eligible employees ·{' '}
              {preflight.availableDays} available person-days
              {activeOptions.length ? ` · ${activeOptions.join(', ')}` : ''}
            </p>
            {preflight.errors.map((e) => (
              <p key={e} role="alert" className="mt-1 text-xs font-medium text-danger">
                {e}
              </p>
            ))}
          </div>
          {generateButton('h-11 shrink-0 px-5')}
        </div>
      ) : (
        <div className="grid gap-6 p-4 sm:p-5 xl:grid-cols-[minmax(0,1fr)_340px]">
          <div className="min-w-0 space-y-5">
            <ScopeGroup title="Pods" hint="all pods" count={config.podIds.length} onClear={() => onChange({ podIds: [] })}>
              {podOptions.length ? (
                <ToggleChips
                  options={podOptions}
                  value={config.podIds}
                  onChange={(podIds) => onChange({ podIds })}
                  label="Pods to schedule"
                  columns="grid-cols-1 sm:grid-cols-2 lg:grid-cols-3"
                />
              ) : (
                <p className="text-sm text-muted">No active pods.</p>
              )}
            </ScopeGroup>
            <ScopeGroup title="Brands" hint="all active brands" count={config.brandIds.length} onClear={() => onChange({ brandIds: [] })}>
              {brandOptions.length ? (
                <ToggleChips
                  options={brandOptions}
                  value={config.brandIds}
                  onChange={(brandIds) => onChange({ brandIds })}
                  label="Brands to schedule"
                  columns="grid-cols-1 sm:grid-cols-2 lg:grid-cols-3"
                />
              ) : (
                <p className="text-sm text-muted">No active brands in the selected pods.</p>
              )}
              {pausedCount > 0 && (
                <p className="mt-2 text-xs text-muted">
                  {pausedCount} paused brand{pausedCount === 1 ? ' is' : 's are'} never scheduled.
                </p>
              )}
            </ScopeGroup>
            <ScopeGroup title="Processes" hint="all processes" count={config.processIds.length} onClear={() => onChange({ processIds: [] })}>
              {processOptions.length ? (
                <ToggleChips
                  options={processOptions}
                  value={config.processIds}
                  onChange={(processIds) => onChange({ processIds })}
                  label="Processes to schedule"
                  columns="grid-cols-1 sm:grid-cols-2 lg:grid-cols-3"
                />
              ) : (
                <p className="text-sm text-muted">The selected brands run no active processes.</p>
              )}
            </ScopeGroup>
          </div>

          <div className="flex min-w-0 flex-col gap-4">
            <div>
              <p className="mb-1 text-sm font-semibold">Options</p>
              <div className="-mx-2">
                {OPTIONS.map((o) => (
                  <Switch key={o.key} checked={config[o.key]} onChange={(v) => onChange({ [o.key]: v })} label={o.label} hint={o.hint} />
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-border bg-surface-muted/40 p-3">
              <p className="text-sm font-semibold">Readiness</p>
              <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-2 text-xs">
                {[
                  ['Brand processes', preflight.brandProcesses],
                  ['Operating days', preflight.operatingDays],
                  ['Shift-slots required', preflight.required],
                  ['Eligible employees', preflight.candidates.length],
                ].map(([label, value]) => (
                  <div key={label as string}>
                    <dt className="text-muted">{label}</dt>
                    <dd className="text-base font-semibold tabular-nums">{value}</dd>
                  </div>
                ))}
              </dl>
              <div className="mt-3">
                <div className="flex justify-between text-xs">
                  <span className="text-muted">Available person-days vs required</span>
                  <span className="font-medium tabular-nums">
                    {preflight.availableDays}/{preflight.required}
                  </span>
                </div>
                <div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-200" aria-hidden="true">
                  <div
                    className={cn('h-full rounded-full', capacity >= 100 ? 'bg-success' : capacity >= 85 ? 'bg-warning' : 'bg-danger')}
                    style={{ width: `${capacity}%` }}
                  />
                </div>
              </div>
            </div>

            {preflight.errors.map((e) => (
              <p key={e} role="alert" className="flex gap-2 rounded-xl bg-danger/10 p-3 text-sm text-danger">
                <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                {e}
              </p>
            ))}
            {preflight.warnings.map((w) => (
              <p key={w} className="flex gap-2 rounded-xl bg-warning/10 p-3 text-xs text-amber-800">
                <TriangleExclamationPoint className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                {w}
              </p>
            ))}

            {generateButton('mt-auto h-12 w-full text-base')}
          </div>
        </div>
      )}
    </section>
  )
}
