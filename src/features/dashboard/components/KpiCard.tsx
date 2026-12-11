import { ArrowUpRight, TrendingDown, TrendingUp, type LucideIcon } from 'lucide-react'
import { cn } from '@/utils/cn'

export type KpiTone = 'brand' | 'violet' | 'sky' | 'emerald' | 'amber' | 'rose'

const TONES: Record<KpiTone, { icon: string; bar: string }> = {
  brand: { icon: 'bg-indigo-50 text-indigo-600 ring-indigo-100', bar: 'bg-indigo-500' },
  violet: { icon: 'bg-violet-50 text-violet-600 ring-violet-100', bar: 'bg-violet-500' },
  sky: { icon: 'bg-sky-50 text-sky-600 ring-sky-100', bar: 'bg-sky-500' },
  emerald: { icon: 'bg-emerald-50 text-emerald-600 ring-emerald-100', bar: 'bg-emerald-500' },
  amber: { icon: 'bg-amber-50 text-amber-600 ring-amber-100', bar: 'bg-amber-500' },
  rose: { icon: 'bg-rose-50 text-rose-600 ring-rose-100', bar: 'bg-rose-500' },
}

export interface KpiTrend {
  label: string
  direction: 'up' | 'down'
  /** Whether this direction is good news (controls colour). */
  positive: boolean
}

export interface KpiCardProps {
  label: string
  value: string
  description: string
  icon: LucideIcon
  tone: KpiTone
  trend?: KpiTrend
  /** 0–100, renders a progress bar under the value. */
  progress?: number
  actionLabel: string
  onClick: () => void
}

export function KpiCard({ label, value, description, icon: Icon, tone, trend, progress, actionLabel, onClick }: KpiCardProps) {
  const toneStyles = TONES[tone]
  const TrendIcon = trend?.direction === 'down' ? TrendingDown : TrendingUp

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`${label}: ${value}. ${actionLabel}`}
      className="card card-interactive group relative flex flex-col overflow-hidden p-5 text-left"
    >
      <div className="flex items-start justify-between gap-3">
        <span className={cn('grid size-11 place-items-center rounded-xl ring-1 transition-transform duration-200 group-hover:scale-105', toneStyles.icon)}>
          <Icon className="size-5" aria-hidden="true" />
        </span>
        {trend && (
          <span
            className={cn(
              'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold',
              trend.positive ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700',
            )}
          >
            <TrendIcon className="size-3.5" aria-hidden="true" />
            {trend.label}
          </span>
        )}
      </div>

      <p className="mt-4 text-sm font-medium text-muted">{label}</p>
      <p className="mt-1 text-3xl font-semibold tracking-tight tabular-nums">{value}</p>

      {progress !== undefined && (
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-surface-muted" aria-hidden="true">
          <div className={cn('h-full rounded-full transition-[width] duration-700', toneStyles.bar)} style={{ width: `${progress}%` }} />
        </div>
      )}

      <div className="mt-3 flex items-end justify-between gap-2 border-t border-border/70 pt-3">
        <p className="text-xs text-muted">{description}</p>
        <span className="flex shrink-0 items-center gap-0.5 text-xs font-medium text-brand-600 opacity-0 transition-all duration-200 group-hover:opacity-100 group-focus-visible:opacity-100">
          {actionLabel}
          <ArrowUpRight className="size-3.5" aria-hidden="true" />
        </span>
      </div>
    </button>
  )
}
