import { ArrowRight, Lightbulb } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { Badge } from '@/components/ui/Badge'
import { Modal } from '@/components/ui/Modal'
import type { OperationalAlert } from '@/types/domain'
import { cn } from '@/utils/cn'
import { CATEGORY_META, SEVERITY_META } from './alertMeta'

interface Props {
  alert: OperationalAlert | null
  onClose: () => void
  onResolve: (alert: OperationalAlert) => void
}

export function AlertDetailsModal({ alert, onClose, onResolve }: Props) {
  const navigate = useNavigate()
  if (!alert) return null

  const category = CATEGORY_META[alert.category]
  const severity = SEVERITY_META[alert.severity]
  const Icon = category.icon

  return (
    <Modal
      open
      onClose={onClose}
      title={alert.title}
      description={alert.summary}
      icon={
        <span className={cn('grid size-10 shrink-0 place-items-center rounded-xl', category.className)}>
          <Icon className="size-5" aria-hidden="true" />
        </span>
      }
      footer={
        <>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => {
              onResolve(alert)
              onClose()
            }}
          >
            Mark as resolved
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              onClose()
              navigate(alert.actionPath)
            }}
          >
            {alert.actionLabel}
            <ArrowRight className="size-4" aria-hidden="true" />
          </button>
        </>
      }
    >
      <div className="mb-4 flex items-center gap-2">
        <Badge tone={severity.tone} dot>
          {severity.label} severity
        </Badge>
        <Badge tone="neutral">{alert.id}</Badge>
      </div>
      <dl className="grid grid-cols-1 gap-x-6 gap-y-3 rounded-xl bg-surface-muted/70 p-4 sm:grid-cols-2">
        {alert.details.map((d) => (
          <div key={d.label}>
            <dt className="text-xs text-muted">{d.label}</dt>
            <dd className="mt-0.5 text-sm font-medium">{d.value}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-4 flex gap-3 rounded-xl border border-brand-100 bg-brand-50/60 p-4">
        <Lightbulb className="mt-0.5 size-4 shrink-0 text-brand-600" aria-hidden="true" />
        <div>
          <p className="text-xs font-semibold text-brand-700">Recommended action</p>
          <p className="mt-0.5 text-sm text-foreground/80">{alert.recommendation}</p>
        </div>
      </div>
    </Modal>
  )
}
