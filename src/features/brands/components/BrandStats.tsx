import { Building, ShieldCheck, TriangleExclamationPoint, UsersRound, type LucideIcon } from 'lucide-react'
import { COVERAGE_TARGET } from '@/lib/brands'
import { averageCoverage } from '@/services/coverageService'
import { cn } from '@/utils/cn'
import type { BrandRow } from '../directory'

interface Props {
  rows: BrandRow[]
  attentionActive: boolean
  onToggleAttention: () => void
}

export function BrandStats({ rows, attentionActive, onToggleAttention }: Props) {
  const count = (s: string) => rows.filter((r) => r.brand.status === s).length
  const tracked = rows.filter((r) => r.coverage.tracked)
  const avg = averageCoverage(tracked.map((r) => r.coverage))
  const onTarget = tracked.filter((r) => r.coverage.onTarget).length
  const staffed = new Set(rows.flatMap((r) => r.staff.map((e) => e.id))).size
  const understaffed = rows.reduce((n, r) => n + r.coverage.understaffed.length, 0)
  const flagged = rows.filter((r) => r.coverage.understaffed.length > 0).length

  const stats: Array<{ label: string; value: string; hint: string; icon: LucideIcon; tone: string; onClick?: () => void; active?: boolean }> = [
    { label: 'Total brands', value: String(rows.length), hint: `${count('active')} active · ${count('onboarding')} onboarding · ${count('paused')} paused`, icon: Building, tone: 'bg-violet-50 text-violet-600 ring-violet-100' },
    { label: 'Assigned employees', value: String(staffed), hint: 'Unique people across all brands', icon: UsersRound, tone: 'bg-indigo-50 text-indigo-600 ring-indigo-100' },
    { label: 'Avg. coverage', value: avg === null ? '—' : `${avg}%`, hint: `${onTarget} of ${tracked.length} on ${COVERAGE_TARGET}% target · 14 days`, icon: ShieldCheck, tone: 'bg-emerald-50 text-emerald-600 ring-emerald-100' },
    {
      label: 'Understaffed processes',
      value: String(understaffed),
      hint: `${flagged} brand${flagged === 1 ? '' : 's'} need attention`,
      icon: TriangleExclamationPoint,
      tone: understaffed ? 'bg-rose-50 text-rose-600 ring-rose-100' : 'bg-slate-100 text-slate-500 ring-slate-200',
      onClick: onToggleAttention,
      active: attentionActive,
    },
  ]

  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
      {stats.map(({ label, value, hint, icon: Icon, tone, onClick, active }) => {
        const body = (
          <>
            <span className={cn('grid size-11 shrink-0 place-items-center rounded-xl ring-1', tone)}>
              <Icon className="size-5" aria-hidden="true" />
            </span>
            <span className="min-w-0">
              <span className="block text-xs font-medium text-muted">{label}</span>
              <span className="block text-2xl font-semibold tracking-tight tabular-nums">{value}</span>
              <span className="hidden truncate text-[11px] text-muted sm:block">{hint}</span>
            </span>
          </>
        )
        return onClick ? (
          <button
            key={label}
            type="button"
            aria-pressed={active}
            onClick={onClick}
            title="Show only brands that need attention"
            className={cn('card card-interactive flex items-center gap-3.5 p-4 text-left', active && 'border-brand-300 ring-2 ring-brand-500/15')}
          >
            {body}
          </button>
        ) : (
          <div key={label} className="card flex items-center gap-3.5 p-4">
            {body}
          </div>
        )
      })}
    </div>
  )
}
