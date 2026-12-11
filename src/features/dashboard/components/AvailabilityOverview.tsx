import { Coffee, PartyPopper, Plane, UserCheck, type LucideIcon } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Avatar } from '@/components/ui/Avatar'
import { SectionCard } from '@/components/ui/SectionCard'
import { formatShift } from '@/lib/workforce'
import { brandIdsOf } from '@/lib/assignments'
import { findBrand, findPod } from '@/services/catalogService'
import type { DayStatus, Employee } from '@/types/domain'
import { cn } from '@/utils/cn'

const STATUS_META: Record<DayStatus, { label: string; short: string; icon: LucideIcon; bar: string; tile: string; empty: string }> = {
  working: {
    label: 'Working today',
    short: 'Working',
    icon: UserCheck,
    bar: 'bg-indigo-500',
    tile: 'bg-indigo-50 text-indigo-600',
    empty: 'Nobody is scheduled to work today.',
  },
  weekly_off: {
    label: 'Weekly off',
    short: 'Weekly off',
    icon: Coffee,
    bar: 'bg-sky-400',
    tile: 'bg-sky-50 text-sky-600',
    empty: 'No weekly offs today.',
  },
  leave: {
    label: 'On approved leave',
    short: 'On leave',
    icon: Plane,
    bar: 'bg-amber-400',
    tile: 'bg-amber-50 text-amber-600',
    empty: 'No approved leave today.',
  },
  holiday: {
    label: 'On holiday',
    short: 'Holiday',
    icon: PartyPopper,
    bar: 'bg-violet-400',
    tile: 'bg-violet-50 text-violet-600',
    empty: 'No holidays today.',
  },
}

const ORDER: DayStatus[] = ['working', 'weekly_off', 'leave', 'holiday']

interface Props {
  className?: string
  groups: Record<DayStatus, Employee[]>
}

export function AvailabilityOverview({ groups, className }: Props) {
  const [selected, setSelected] = useState<DayStatus>('working')
  const total = ORDER.reduce((s, k) => s + groups[k].length, 0)
  const availability = total ? Math.round((groups.working.length / total) * 100) : 0
  const list = groups[selected]
  const meta = STATUS_META[selected]

  return (
    <SectionCard
      className={className}
      title="Today's workforce availability"
      description="Select a status to see who is in each group"
      action={
        <div className="text-right">
          <p className="text-xl font-semibold tabular-nums">{availability}%</p>
          <p className="text-[11px] text-muted">Available</p>
        </div>
      }
    >
      {/* Proportion bar */}
      <div className="flex h-2.5 gap-0.5 overflow-hidden rounded-full" role="img" aria-label={`${groups.working.length} of ${total} employees working today`}>
        {ORDER.map((k) =>
          groups[k].length ? (
            <div
              key={k}
              className={cn('h-full transition-opacity', STATUS_META[k].bar, selected !== k && 'opacity-50')}
              style={{ width: `${(groups[k].length / total) * 100}%` }}
            />
          ) : null,
        )}
      </div>

      {/* Status tiles */}
      <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4">
        {ORDER.map((k) => {
          const m = STATUS_META[k]
          const Icon = m.icon
          const active = selected === k
          return (
            <button
              key={k}
              type="button"
              aria-pressed={active}
              onClick={() => setSelected(k)}
              className={cn(
                'rounded-xl border p-3.5 text-left transition-all duration-200',
                active ? 'border-brand-300 bg-brand-50/50 ring-2 ring-brand-500/15' : 'border-border hover:border-brand-200 hover:bg-surface-muted/60',
              )}
            >
              <span className={cn('grid size-8 place-items-center rounded-lg', m.tile)}>
                <Icon className="size-4" aria-hidden="true" />
              </span>
              <p className="mt-3 text-2xl font-semibold tabular-nums">{groups[k].length}</p>
              <p className="text-xs text-muted">{m.label}</p>
            </button>
          )
        })}
      </div>

      {/* Employee list */}
      <div className="mt-4 rounded-xl border border-border">
        <div className="flex items-center justify-between border-b border-border px-4 py-2.5">
          <p className="text-xs font-semibold tracking-wide text-muted uppercase">{meta.short}</p>
          <p className="text-xs text-muted">{list.length} employees</p>
        </div>
        {list.length === 0 ? (
          <p className="px-4 py-6 text-center text-sm text-muted">{meta.empty}</p>
        ) : (
          <ul className="max-h-64 divide-y divide-border overflow-y-auto">
            {list.map((e) => (
              <li key={e.id}>
                <Link to={`/employees/${e.id}`} className="flex items-center gap-3 px-4 py-2.5 transition-colors hover:bg-surface-muted/60">
                  <Avatar name={e.name} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{e.name}</p>
                    <p className="truncate text-xs text-muted">
                      {e.id} · Pod {findPod(e.podId)?.name} ·{' '}
                      {brandIdsOf(e)
                        .map((b) => findBrand(b)?.name)
                        .filter(Boolean)
                        .join(', ')}
                    </p>
                  </div>
                  <span className="hidden text-xs text-muted sm:block">{selected === 'working' ? formatShift(e.shift) : e.designation}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </SectionCard>
  )
}
