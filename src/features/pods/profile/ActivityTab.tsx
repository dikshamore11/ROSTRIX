import { ArrowDownLeft, ArrowUpRight, Building, Crown, History, PencilLine, Plus, Power, type LucideIcon } from 'lucide-react'
import { EmptyState } from '@/components/ui/EmptyState'
import type { PodActivity, PodActivityType } from '@/types/domain'
import { cn } from '@/utils/cn'
import { formatRelativeTime } from '@/utils/date'

const META: Record<PodActivityType, { icon: LucideIcon; tone: string }> = {
  created: { icon: Plus, tone: 'bg-brand-50 text-brand-600' },
  updated: { icon: PencilLine, tone: 'bg-slate-100 text-slate-600' },
  status: { icon: Power, tone: 'bg-slate-100 text-slate-600' },
  lead: { icon: Crown, tone: 'bg-amber-50 text-amber-600' },
  member_in: { icon: ArrowDownLeft, tone: 'bg-emerald-50 text-emerald-600' },
  member_out: { icon: ArrowUpRight, tone: 'bg-rose-50 text-rose-600' },
  brand_in: { icon: Building, tone: 'bg-sky-50 text-sky-600' },
  brand_out: { icon: Building, tone: 'bg-slate-100 text-slate-500' },
}

export function ActivityTab({ entries }: { entries: PodActivity[] }) {
  if (entries.length === 0) {
    return (
      <div className="card">
        <EmptyState icon={History} title="No activity yet" description="Lead changes, transfers and brand moves for this pod will appear here." />
      </div>
    )
  }
  return (
    <section className="card p-5">
      <h2 className="section-title">Activity</h2>
      <p className="section-subtitle">Lead changes, member transfers, brand moves and edits · newest first</p>
      <ol className="relative mt-5 space-y-5 border-l border-border pl-6">
        {entries.map((a) => {
          const { icon: Icon, tone } = META[a.type]
          return (
            <li key={a.id} className="relative">
              <span className={cn('absolute top-0 -left-[37px] grid size-7 place-items-center rounded-full ring-4 ring-surface', tone)}>
                <Icon className="size-3.5" aria-hidden="true" />
              </span>
              <p className="text-sm font-medium">{a.title}</p>
              {a.detail && <p className="text-xs text-muted">{a.detail}</p>}
              <time dateTime={a.at} className="text-[11px] text-muted" title={new Date(a.at).toLocaleString('en-IN')}>
                {formatRelativeTime(a.at)}
              </time>
            </li>
          )
        })}
      </ol>
    </section>
  )
}
