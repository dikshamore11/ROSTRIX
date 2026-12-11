import { CalendarDays, CalendarOff, Settings2, UserPlus, type LucideIcon } from 'lucide-react'
import { useState } from 'react'
import { FilterChips } from '@/components/ui/FilterChips'
import { SectionCard } from '@/components/ui/SectionCard'
import type { ActivityItem, ActivityType } from '@/types/domain'
import { cn } from '@/utils/cn'
import { formatRelativeTime } from '@/utils/date'

type Filter = 'all' | ActivityType

const TYPE_META: Record<ActivityType, { label: string; icon: LucideIcon; className: string }> = {
  roster: { label: 'Roster', icon: CalendarDays, className: 'bg-indigo-50 text-indigo-600 ring-indigo-100' },
  leave: { label: 'Leaves', icon: CalendarOff, className: 'bg-amber-50 text-amber-600 ring-amber-100' },
  assignment: { label: 'Assignments', icon: UserPlus, className: 'bg-emerald-50 text-emerald-600 ring-emerald-100' },
  operations: { label: 'Operations', icon: Settings2, className: 'bg-violet-50 text-violet-600 ring-violet-100' },
}

interface Props {
  items: ActivityItem[]
}

export function RecentActivity({ items }: Props) {
  const [filter, setFilter] = useState<Filter>('all')
  const visible = filter === 'all' ? items : items.filter((i) => i.type === filter)

  return (
    <SectionCard title="Recent activity" description="Latest roster, leave and assignment changes">
      <div className="-mt-1 mb-4">
        <FilterChips<Filter>
          label="Activity type"
          value={filter}
          onChange={setFilter}
          options={[{ value: 'all', label: 'All' }, ...(Object.keys(TYPE_META) as ActivityType[]).map((t) => ({ value: t, label: TYPE_META[t].label }))]}
        />
      </div>

      {visible.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted">No activity in this category.</p>
      ) : (
        <ol className="relative space-y-5">
          <span className="absolute top-2 bottom-2 left-[17px] w-px bg-border" aria-hidden="true" />
          {visible.map((item) => {
            const meta = TYPE_META[item.type]
            const Icon = meta.icon
            return (
              <li key={item.id} className="relative flex gap-3">
                <span className={cn('relative z-10 grid size-9 shrink-0 place-items-center rounded-full ring-4 ring-surface', meta.className)}>
                  <Icon className="size-4" aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1 pt-1">
                  <p className="text-sm leading-snug">
                    <span className="font-semibold">{item.actor}</span> <span className="text-muted">{item.action}</span>{' '}
                    <span className="font-medium">{item.target}</span>
                  </p>
                  <p className="mt-0.5 text-xs text-muted">
                    <time dateTime={item.timestamp}>{formatRelativeTime(item.timestamp)}</time> · {meta.label}
                  </p>
                </div>
              </li>
            )
          })}
        </ol>
      )}
    </SectionCard>
  )
}
