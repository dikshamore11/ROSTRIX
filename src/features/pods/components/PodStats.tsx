import { Boxes, CalendarOff, ShieldCheck, TriangleExclamationPoint, UsersRound, type LucideIcon } from 'lucide-react'
import { COVERAGE_TARGET } from '@/lib/brands'
import type { PodOverview } from '@/services/podMetrics'
import { cn } from '@/utils/cn'

interface Props {
  rows: PodOverview[]
  attentionActive: boolean
  onToggleAttention: () => void
}

export function PodStats({ rows, attentionActive, onToggleAttention }: Props) {
  const active = rows.filter((r) => r.pod.status === 'active').length
  const people = rows.reduce((n, r) => n + r.members.length, 0)
  const activePeople = rows.reduce((n, r) => n + r.active.length, 0)
  const onLeave = rows.reduce((n, r) => n + r.onLeave.length, 0)
  const values = rows.map((r) => r.coverage).filter((c): c is number => c !== null)
  const avg = values.length ? Math.round(values.reduce((s, v) => s + v, 0) / values.length) : null
  const flagged = rows.filter((r) => r.issues.length > 0).length

  const stats: Array<{ label: string; value: string; hint: string; icon: LucideIcon; tone: string; onClick?: () => void; active?: boolean }> = [
    { label: 'Total pods', value: String(rows.length), hint: `${active} active · ${rows.length - active} inactive`, icon: Boxes, tone: 'bg-violet-50 text-violet-600 ring-violet-100' },
    { label: 'Team members', value: String(people), hint: `${activePeople} available · avg ${rows.length ? Math.round(people / rows.length) : 0} per pod`, icon: UsersRound, tone: 'bg-indigo-50 text-indigo-600 ring-indigo-100' },
    { label: 'On leave today', value: String(onLeave), hint: 'Approved or extended leave', icon: CalendarOff, tone: 'bg-amber-50 text-amber-600 ring-amber-100' },
    { label: 'Avg. coverage', value: avg === null ? '—' : `${avg}%`, hint: `Pod brands vs ${COVERAGE_TARGET}% target · 14 days`, icon: ShieldCheck, tone: 'bg-emerald-50 text-emerald-600 ring-emerald-100' },
    {
      label: 'Need attention',
      value: String(flagged),
      hint: 'No lead, low coverage or gaps',
      icon: TriangleExclamationPoint,
      tone: flagged ? 'bg-rose-50 text-rose-600 ring-rose-100' : 'bg-slate-100 text-slate-500 ring-slate-200',
      onClick: onToggleAttention,
      active: attentionActive,
    },
  ]

  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-5 lg:gap-4">
      {stats.map(({ label, value, hint, icon: Icon, tone, onClick, active: on }) => {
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
            aria-pressed={on}
            onClick={onClick}
            title="Show only pods that need attention"
            className={cn('card card-interactive col-span-2 flex items-center gap-3.5 p-4 text-left lg:col-span-1', on && 'border-brand-300 ring-2 ring-brand-500/15')}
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
