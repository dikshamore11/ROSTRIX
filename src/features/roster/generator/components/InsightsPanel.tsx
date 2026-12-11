import {
  CalendarX2,
  ChevronDown,
  CircleCheck,
  Lightbulb,
  Plane,
  ShieldAlert,
  TrendingDown,
  UserRoundX,
  UsersRound,
  Building2,
  type LucideIcon,
} from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Badge, type BadgeTone } from '@/components/ui/Badge'
import { FilterChips } from '@/components/ui/FilterChips'
import { ROUTES } from '@/lib/navigation'
import type { InsightCategory, InsightSeverity, RosterInsight } from '@/services/rosterInsights'
import { cn } from '@/utils/cn'

interface Props {
  insights: RosterInsight[]
  onDay: (date: string) => void
  onEdit: (employeeId: string, date: string) => void
}

const CATEGORY: Record<InsightCategory, { label: string; icon: LucideIcon }> = {
  understaffed: { label: 'Understaffed', icon: TrendingDown },
  uncovered: { label: 'Uncovered days', icon: CalendarX2 },
  availability: { label: 'Availability', icon: UsersRound },
  leave: { label: 'Leave', icon: Plane },
  conflict: { label: 'Conflicts', icon: ShieldAlert },
  unassigned: { label: 'Unassigned', icon: UserRoundX },
  brand_minimum: { label: 'Brand minimum', icon: Building2 },
}

const SEVERITY: Record<InsightSeverity, { label: string; tone: BadgeTone; bar: string }> = {
  critical: { label: 'Critical', tone: 'danger', bar: 'bg-danger' },
  high: { label: 'High', tone: 'warning', bar: 'bg-warning' },
  medium: { label: 'Medium', tone: 'info', bar: 'bg-info' },
  low: { label: 'Low', tone: 'neutral', bar: 'bg-slate-300' },
}

const PREVIEW_ITEMS = 6

function InsightCard({ insight, onDay, onEdit }: { insight: RosterInsight } & Pick<Props, 'onDay' | 'onEdit'>) {
  const [expanded, setExpanded] = useState(false)
  const { icon: Icon, label } = CATEGORY[insight.category]
  const severity = SEVERITY[insight.severity]
  const items = expanded ? insight.items : insight.items.slice(0, PREVIEW_ITEMS)

  return (
    <li className="relative overflow-hidden rounded-xl border border-border bg-surface">
      <span className={cn('absolute inset-y-0 left-0 w-1', severity.bar)} aria-hidden="true" />
      <div className="p-4 pl-5">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="flex min-w-0 items-start gap-2.5">
            <Icon className="mt-0.5 size-4.5 shrink-0 text-muted" aria-hidden="true" />
            <div className="min-w-0">
              <h3 className="text-sm font-semibold">{insight.title}</h3>
              <p className="mt-0.5 text-xs text-muted">{insight.detail}</p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <Badge tone="neutral">{label}</Badge>
            <Badge tone={severity.tone} dot>
              {severity.label}
            </Badge>
          </div>
        </div>

        <div className="mt-3 flex gap-2 rounded-lg bg-brand-50/70 p-3 text-xs text-brand-900">
          <Lightbulb className="mt-0.5 size-4 shrink-0 text-brand-600" aria-hidden="true" />
          <p>
            <span className="font-semibold">Recommendation: </span>
            {insight.recommendation}
          </p>
        </div>

        {insight.items.length > 0 && (
          <>
            <ul className="mt-3 flex flex-wrap gap-1.5">
              {items.map((item) => {
                const body = (
                  <>
                    <span className="font-medium">{item.label}</span>
                    {item.detail && <span className="text-muted"> · {item.detail}</span>}
                  </>
                )
                const cls =
                  'inline-flex min-h-8 max-w-full items-center rounded-lg border border-border bg-surface-muted/50 px-2.5 py-1 text-left text-xs hover:border-brand-300 hover:bg-brand-50'
                return (
                  <li key={`${item.label}-${item.date ?? ''}-${item.employeeId ?? ''}`} className="max-w-full">
                    {item.employeeId && item.date ? (
                      <button type="button" className={cls} onClick={() => onEdit(item.employeeId!, item.date!)} title="Open this assignment">
                        <span className="truncate">{body}</span>
                      </button>
                    ) : item.date ? (
                      <button type="button" className={cls} onClick={() => onDay(item.date!)} title="Open the daily summary">
                        <span className="truncate">{body}</span>
                      </button>
                    ) : item.employeeId ? (
                      <Link to={`${ROUTES.employees}/${item.employeeId}`} className={cls} title="Open employee profile">
                        <span className="truncate">{body}</span>
                      </Link>
                    ) : (
                      <span className={cls}>{body}</span>
                    )}
                  </li>
                )
              })}
            </ul>
            {insight.items.length > PREVIEW_ITEMS && (
              <button
                type="button"
                className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-brand-600 hover:underline"
                onClick={() => setExpanded((v) => !v)}
              >
                <ChevronDown className={cn('size-3.5 transition-transform', expanded && 'rotate-180')} />
                {expanded ? 'Show fewer' : `Show all ${insight.items.length}`}
              </button>
            )}
          </>
        )}
      </div>
    </li>
  )
}

/** Detected issues with causes, recommendations and links to the affected days / people. */
export function InsightsPanel({ insights, onDay, onEdit }: Props) {
  const [category, setCategory] = useState<'' | InsightCategory>('')
  const present = (Object.keys(CATEGORY) as InsightCategory[]).filter((c) => insights.some((i) => i.category === c))
  const active = category && present.includes(category) ? category : ''
  const visible = active ? insights.filter((i) => i.category === active) : insights

  if (insights.length === 0) {
    return (
      <div className="flex flex-col items-center gap-2 px-4 py-14 text-center">
        <span className="grid size-12 place-items-center rounded-2xl bg-success/10 text-success">
          <CircleCheck className="size-6" />
        </span>
        <p className="font-semibold">No issues detected</p>
        <p className="max-w-md text-sm text-muted">
          Every required position is covered, nobody is double-booked or scheduled on leave, and all in-scope employees are used.
        </p>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <div className="overflow-x-auto">
        <FilterChips
          label="Issue category"
          value={active}
          onChange={setCategory}
          options={[
            { value: '', label: 'All', count: insights.length },
            ...present.map((c) => ({ value: c, label: CATEGORY[c].label, count: insights.filter((i) => i.category === c).length })),
          ]}
        />
      </div>
      <ul className="space-y-3">
        {visible.map((i) => (
          <InsightCard key={i.id} insight={i} onDay={onDay} onEdit={onEdit} />
        ))}
      </ul>
    </div>
  )
}
