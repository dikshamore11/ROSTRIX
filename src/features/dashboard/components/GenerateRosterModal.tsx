import { ArrowRight, CircleCheck, Sparkles, TriangleExclamationPoint } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { Modal } from '@/components/ui/Modal'
import { ROUTES, rosterGeneratorPath } from '@/lib/navigation'
import type { DashboardSummary } from '@/services/dashboardService'
import { cn } from '@/utils/cn'

interface Props {
  open: boolean
  onClose: () => void
  /** yyyy-mm */
  month: string
  monthLabel: string
  summary: DashboardSummary
  pendingLeaves: number
}

export function GenerateRosterModal({ open, onClose, month, monthLabel, summary, pendingLeaves }: Props) {
  const navigate = useNavigate()

  const checks = [
    { ok: true, label: `${summary.totalEmployees} employees with shift preferences` },
    { ok: true, label: `${summary.activeBrands} brands with coverage requirements` },
    { ok: pendingLeaves === 0, label: pendingLeaves ? `${pendingLeaves} leave requests still pending` : 'All leave requests reviewed' },
    { ok: summary.conflicts === 0, label: summary.conflicts ? `${summary.conflicts} scheduling conflicts unresolved` : 'No scheduling conflicts' },
  ]

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Generate roster · ${monthLabel}`}
      description="Pre-flight check before the scheduling engine builds the monthly roster."
      icon={
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-linear-to-br from-brand-500 to-violet-600 text-white">
          <Sparkles className="size-5" aria-hidden="true" />
        </span>
      }
      footer={
        <>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => {
              onClose()
              navigate(ROUTES.roster)
            }}
          >
            Open Monthly Roster
            <ArrowRight className="size-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              onClose()
              navigate(rosterGeneratorPath(month))
            }}
          >
            <Sparkles className="size-4" aria-hidden="true" />
            Open roster generator
          </button>
        </>
      }
    >
      <ul className="space-y-2.5">
        {checks.map((c) => (
          <li key={c.label} className="flex items-center gap-2.5 text-sm">
            {c.ok ? (
              <CircleCheck className="size-4 shrink-0 text-success" aria-label="Ready" />
            ) : (
              <TriangleExclamationPoint className="size-4 shrink-0 text-warning" aria-label="Needs attention" />
            )}
            <span className={cn(!c.ok && 'font-medium')}>{c.label}</span>
          </li>
        ))}
      </ul>
      <div className="mt-5 rounded-xl border border-dashed border-brand-200 bg-brand-50/50 p-4 text-sm">
        <p className="font-semibold text-brand-700">Constraint-based roster generator</p>
        <p className="mt-1 text-muted">
          Builds a draft roster from employee mappings, staffing minimums, weekly offs, holidays and approved leave. Choose the scope, review coverage and issues, edit, then
          publish — the published roster is untouched until you do.
        </p>
      </div>
    </Modal>
  )
}
