import { Building, Layers, TriangleExclamationPoint, UsersRound, type LucideIcon } from 'lucide-react'
import { cn } from '@/utils/cn'
import { needsAttention, type ProcessRow } from '../directory'

interface Props {
  rows: ProcessRow[]
  attentionActive: boolean
  onToggleAttention: () => void
}

export function ProcessStats({ rows, attentionActive, onToggleAttention }: Props) {
  const active = rows.filter((r) => r.process.status === 'active').length
  const custom = rows.filter((r) => r.process.custom).length
  const links = rows.reduce((n, r) => n + r.overview.links.length, 0)
  const brands = new Set(rows.flatMap((r) => r.overview.links.map((l) => l.brand.id))).size
  const people = new Set(rows.flatMap((r) => r.overview.assigned.map((e) => e.id))).size
  const flagged = rows.filter((r) => needsAttention(r.overview)).length
  const unstaffed = rows.reduce((n, r) => n + r.overview.unstaffedLinks.length, 0)

  const stats: Array<{ label: string; value: number; hint: string; icon: LucideIcon; tone: string; onClick?: () => void; active?: boolean }> = [
    { label: 'Total processes', value: rows.length, hint: `${active} active · ${rows.length - active} inactive · ${custom} custom`, icon: Layers, tone: 'bg-violet-50 text-violet-600 ring-violet-100' },
    { label: 'Brand links', value: links, hint: `Across ${brands} brand${brands === 1 ? '' : 's'}`, icon: Building, tone: 'bg-sky-50 text-sky-600 ring-sky-100' },
    { label: 'Assigned employees', value: people, hint: 'Unique people on any process', icon: UsersRound, tone: 'bg-indigo-50 text-indigo-600 ring-indigo-100' },
    {
      label: 'Need attention',
      value: flagged,
      hint: `${unstaffed} brand link${unstaffed === 1 ? '' : 's'} with no employees`,
      icon: TriangleExclamationPoint,
      tone: flagged ? 'bg-rose-50 text-rose-600 ring-rose-100' : 'bg-slate-100 text-slate-500 ring-slate-200',
      onClick: onToggleAttention,
      active: attentionActive,
    },
  ]

  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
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
            title="Show only processes that need attention"
            className={cn('card card-interactive flex items-center gap-3.5 p-4 text-left', on && 'border-brand-300 ring-2 ring-brand-500/15')}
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
