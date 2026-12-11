import { CalendarDays, Plus, SlidersHorizontal, Trash2, UserPlus, X } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Avatar } from '@/components/ui/Avatar'
import { Badge } from '@/components/ui/Badge'
import { useToast } from '@/components/ui/toast-context'
import { useProcesses } from '@/hooks/useBrands'
import { describeSchedule } from '@/lib/brands'
import { ROUTES } from '@/lib/navigation'
import { assignmentService } from '@/services/assignmentService'
import { PROCESS_HEALTH, type BrandCoverage } from '@/services/coverageService'
import type { Brand } from '@/types/domain'
import { cn } from '@/utils/cn'
import type { ConfirmRequest } from '../components/ConfirmDialog'
import type { ProcessRuleTarget } from '../components/ProcessRuleModal'

interface Props {
  brand: Brand
  coverage: BrandCoverage
  onAssign: (processId: string) => void
  onEditRule: (target: NonNullable<ProcessRuleTarget>) => void
  onConfirm: (request: ConfirmRequest) => void
}

export function ProcessesTab({ brand, coverage, onAssign, onEditRule, onConfirm }: Props) {
  const toast = useToast()
  const processes = useProcesses()

  const confirmRemoveProcess = (processId: string) => {
    const name = processes.find((p) => p.id === processId)?.name ?? processId
    const impact = assignmentService.impactOfRemovingProcesses(brand.id, [processId])
    onConfirm({
      title: `Stop running ${name} for ${brand.name}?`,
      description: 'The process rule and its staffing requirement are removed from this brand.',
      confirmLabel: 'Remove process',
      body: (
        <p className="text-sm text-muted">
          {impact.length > 0 ? (
            <>
              <strong className="text-foreground">{impact.length}</strong> employee{impact.length > 1 ? 's' : ''} will be unassigned from {name}:{' '}
              {impact.map((i) => i.employee.name).join(', ')}. Their other responsibilities are kept.
            </>
          ) : (
            'No employees are assigned to this process.'
          )}
        </p>
      ),
      onConfirm: async () => {
        await assignmentService.removeProcessFromBrand(brand.id, processId)
        toast({ title: 'Process removed', description: `${name} is no longer run for ${brand.name}.`, tone: 'success' })
      },
    })
  }

  const unassignFromProcess = async (employeeId: string, employeeName: string, processId: string) => {
    await assignmentService.unassign(brand.id, employeeId, processId)
    const name = processes.find((p) => p.id === processId)?.shortName
    toast({ title: 'Assignment removed', description: `${employeeName} no longer handles ${name} for ${brand.name}.`, tone: 'success' })
  }

  const canAddMore = processes.some((p) => p.status === 'active' && !brand.processes.some((r) => r.processId === p.id))

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="section-title">Processes</h2>
          <p className="section-subtitle">Each process has its own staffing minimum and team. The same employee can work several processes.</p>
        </div>
        <button type="button" className="btn btn-primary h-10" onClick={() => onEditRule({ mode: 'add' })} disabled={!canAddMore} title={canAddMore ? undefined : 'Every process is already added'}>
          <Plus className="size-4" /> Add process
        </button>
      </div>

      <ul className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {coverage.processes.map((pc) => {
          const process = processes.find((p) => p.id === pc.processId)
          const health = PROCESS_HEALTH[pc.health]
          const fill = Math.min(100, (pc.assigned.length / Math.max(1, pc.recommended)) * 100)
          return (
            <li key={pc.processId} className="card flex flex-col">
              <div className="flex items-start gap-3 p-5 pb-4">
                <span className="grid h-10 min-w-12 shrink-0 place-items-center rounded-xl px-2 text-xs font-bold text-white" style={{ backgroundColor: process?.color ?? '#64748b' }}>
                  {process?.shortName ?? '?'}
                </span>
                <div className="min-w-0 flex-1">
                  <h3 className="flex flex-wrap items-center gap-2 font-semibold">
                    {process?.name ?? pc.processId}
                    {process?.custom && <Badge>Custom</Badge>}
                    {pc.inactive && <Badge>Inactive</Badge>}
                  </h3>
                  <p className="line-clamp-2 text-xs text-muted">{process?.description}</p>
                </div>
                {coverage.tracked && !pc.inactive && <Badge tone={health.tone}>{health.label}</Badge>}
              </div>

              <div className="grid grid-cols-3 gap-px border-y border-border bg-border text-center">
                {[
                  { label: 'Min on duty', value: pc.minStaff },
                  { label: 'Assigned', value: pc.assigned.length },
                  { label: 'Recommended', value: pc.recommended },
                ].map((s) => (
                  <div key={s.label} className="bg-surface px-2 py-2.5">
                    <p className="text-lg font-semibold tabular-nums">{s.value}</p>
                    <p className="text-[11px] text-muted">{s.label}</p>
                  </div>
                ))}
              </div>

              <div className="flex-1 space-y-3 p-5">
                <div>
                  <div className="mb-1 flex justify-between text-xs">
                    <span className="text-muted">Headcount vs recommended</span>
                    <span className="font-medium tabular-nums">{coverage.tracked && pc.percent !== null ? `${Math.round(pc.percent)}% covered · 14 days` : '—'}</span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-surface-muted">
                    <div className={cn('h-full rounded-full', pc.health === 'healthy' ? 'bg-success' : pc.health === 'at_risk' ? 'bg-warning' : 'bg-danger')} style={{ width: `${fill}%` }} />
                  </div>
                </div>
                <p className="flex items-center gap-1.5 text-xs text-muted">
                  <CalendarDays className="size-3.5" aria-hidden="true" />
                  {describeSchedule(pc.schedule)} {pc.inherited ? '· inherited from brand' : '· process-specific'}
                </p>

                {pc.assigned.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-danger/30 px-3 py-4 text-center text-xs font-medium text-danger">Nobody is assigned to this process yet.</p>
                ) : (
                  <ul className="flex flex-wrap gap-1.5" aria-label={`Employees on ${process?.name}`}>
                    {pc.assigned.map((e) => (
                      <li key={e.id} className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface py-0.5 pr-1 pl-0.5 text-xs">
                        <Avatar name={e.name} size="xs" />
                        <Link to={`${ROUTES.employees}/${e.id}`} className="font-medium hover:text-brand-700">
                          {e.name}
                        </Link>
                        {e.status === 'on_leave' && <span className="text-[10px] text-warning">on leave</span>}
                        <button
                          type="button"
                          className="grid size-5 place-items-center rounded-full text-muted hover:bg-danger/10 hover:text-danger"
                          onClick={() => void unassignFromProcess(e.id, e.name, pc.processId)}
                          aria-label={`Unassign ${e.name} from ${process?.name}`}
                          title="Unassign from this process"
                        >
                          <X className="size-3" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="flex flex-wrap gap-2 border-t border-border px-5 py-3">
                <button type="button" className="btn btn-secondary h-9" onClick={() => onAssign(pc.processId)} disabled={pc.inactive} title={pc.inactive ? 'Process is inactive' : undefined}>
                  <UserPlus className="size-4" /> Assign
                </button>
                <button type="button" className="btn btn-ghost h-9" onClick={() => onEditRule({ mode: 'edit', processId: pc.processId })}>
                  <SlidersHorizontal className="size-4" /> Edit rule
                </button>
                <button
                  type="button"
                  className="btn btn-ghost ml-auto h-9 text-danger hover:bg-danger/10"
                  onClick={() => confirmRemoveProcess(pc.processId)}
                  disabled={brand.processes.length <= 1}
                  title={brand.processes.length <= 1 ? 'A brand must run at least one process' : 'Remove process from brand'}
                >
                  <Trash2 className="size-4" /> Remove
                </button>
              </div>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
