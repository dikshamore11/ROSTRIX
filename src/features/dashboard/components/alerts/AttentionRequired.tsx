import { CircleCheck, ChevronRight } from 'lucide-react'
import { useState } from 'react'
import { Badge } from '@/components/ui/Badge'
import { SectionCard } from '@/components/ui/SectionCard'
import { useToast } from '@/components/ui/toast-context'
import type { OperationalAlert } from '@/types/domain'
import { cn } from '@/utils/cn'
import { AlertDetailsModal } from './AlertDetailsModal'
import { CATEGORY_META, SEVERITY_META } from './alertMeta'

interface Props {
  className?: string
  alerts: OperationalAlert[]
}

export function AttentionRequired({ alerts: initialAlerts, className }: Props) {
  const toast = useToast()
  const [alerts, setAlerts] = useState(initialAlerts)
  const [selected, setSelected] = useState<OperationalAlert | null>(null)

  const resolve = (alert: OperationalAlert) => {
    setAlerts((list) => list.filter((a) => a.id !== alert.id))
    toast({ title: 'Alert resolved', description: alert.title, tone: 'success' })
  }

  const critical = alerts.filter((a) => a.severity === 'critical' || a.severity === 'high').length

  return (
    <SectionCard
      className={className}
      title="Attention required"
      description={alerts.length ? `${alerts.length} open items · ${critical} high priority` : 'No open items'}
      action={
        alerts.length > 0 && (
          <Badge tone="danger" dot>
            {alerts.length} open
          </Badge>
        )
      }
    >
      {alerts.length === 0 ? (
        <div className="flex flex-col items-center gap-2 py-10 text-center">
          <span className="grid size-11 place-items-center rounded-full bg-success/10 text-success">
            <CircleCheck className="size-5" aria-hidden="true" />
          </span>
          <p className="text-sm font-medium">All clear</p>
          <p className="text-xs text-muted">Every operational alert has been resolved.</p>
        </div>
      ) : (
        <ul className="space-y-3">
          {alerts.map((a) => {
            const category = CATEGORY_META[a.category]
            const severity = SEVERITY_META[a.severity]
            const Icon = category.icon
            return (
              <li
                key={a.id}
                className="group relative flex gap-3 overflow-hidden rounded-xl border border-border p-3.5 pl-4 transition-all duration-200 hover:border-brand-200 hover:shadow-card"
              >
                <span className={cn('absolute inset-y-0 left-0 w-1', severity.accent)} aria-hidden="true" />
                <span className={cn('grid size-9 shrink-0 place-items-center rounded-lg', category.className)}>
                  <Icon className="size-4" aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-semibold">{a.title}</p>
                    <Badge tone={severity.tone}>{severity.label}</Badge>
                  </div>
                  <p className="mt-0.5 text-xs text-muted">{a.summary}</p>
                  <button
                    type="button"
                    onClick={() => setSelected(a)}
                    className="mt-2 inline-flex items-center gap-0.5 text-xs font-semibold text-brand-600 transition-colors hover:text-brand-700"
                  >
                    View details
                    <ChevronRight className="size-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                  </button>
                </div>
              </li>
            )
          })}
        </ul>
      )}
      <AlertDetailsModal alert={selected} onClose={() => setSelected(null)} onResolve={resolve} />
    </SectionCard>
  )
}
