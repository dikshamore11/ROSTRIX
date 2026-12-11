import { PencilLine, Plus, Power, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Badge } from '@/components/ui/Badge'
import { Modal } from '@/components/ui/Modal'
import { useToast } from '@/components/ui/toast-context'
import { useLeaves, useLeaveTypes } from '@/hooks/useLeaves'
import { leaveTypeService } from '@/services/leaveTypeService'
import type { LeaveTypeConfig } from '@/types/domain'
import { cn } from '@/utils/cn'
import { LeaveTypeFormModal, type LeaveTypeFormState } from './LeaveTypeFormModal'

const BUTTON = 'grid size-8 place-items-center rounded-lg text-muted transition-colors disabled:cursor-not-allowed disabled:opacity-40'

/** Admin configuration of leave types. */
export function LeaveTypesPanel() {
  const toast = useToast()
  const types = useLeaveTypes()
  const leaves = useLeaves()
  const [form, setForm] = useState<LeaveTypeFormState>(null)
  const [deleting, setDeleting] = useState<LeaveTypeConfig | null>(null)
  const usage = (id: string) => leaves.filter((l) => l.typeId === id).length
  const activeCount = types.filter((t) => t.active).length

  const toggle = (t: LeaveTypeConfig) => {
    try {
      leaveTypeService.setActive(t.id, !t.active)
      toast({
        title: t.active ? 'Leave type deactivated' : 'Leave type activated',
        description: t.active ? `${t.name} can no longer be chosen for new requests. Existing requests are kept.` : `${t.name} is available again.`,
        tone: 'success',
      })
    } catch (err) {
      toast({ title: 'Not allowed', description: err instanceof Error ? err.message : '', tone: 'error' })
    }
  }

  return (
    <section className="card overflow-hidden">
      <div className="flex flex-col gap-3 border-b border-border p-4 sm:flex-row sm:items-center">
        <div className="flex-1">
          <h2 className="text-sm font-semibold">Leave types</h2>
          <p className="text-xs text-muted">Configure the types employees can apply for, their back-dating rules, per-request limits and annual allowances.</p>
        </div>
        <button type="button" className="btn btn-primary h-9" onClick={() => setForm({ mode: 'create' })}>
          <Plus className="size-4" /> Add leave type
        </button>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[860px] text-left text-sm">
          <thead>
            <tr className="border-b border-border bg-surface-muted/60 text-xs text-muted">
              <th scope="col" className="px-5 py-2.5 font-medium">
                Type
              </th>
              <th scope="col" className="px-3 py-2.5 font-medium">
                Code
              </th>
              <th scope="col" className="px-3 py-2.5 font-medium">
                Pay
              </th>
              <th scope="col" className="px-3 py-2.5 font-medium">
                Back-dating
              </th>
              <th scope="col" className="px-3 py-2.5 font-medium">
                Max / request
              </th>
              <th scope="col" className="px-3 py-2.5 font-medium">
                Annual allowance
              </th>
              <th scope="col" className="px-3 py-2.5 text-right font-medium">
                Requests
              </th>
              <th scope="col" className="px-3 py-2.5 font-medium">
                Status
              </th>
              <th scope="col" className="px-5 py-2.5 text-right font-medium">
                Actions
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {types.map((t) => {
              const used = usage(t.id)
              const lastActive = t.active && activeCount === 1
              return (
                <tr key={t.id} className={cn(!t.active && 'text-muted')}>
                  <td className="px-5 py-3">
                    <div className="flex items-center gap-2.5">
                      <span className="size-3 shrink-0 rounded-full" style={{ backgroundColor: t.color }} aria-hidden="true" />
                      <div className="min-w-0">
                        <p className="font-medium text-foreground">{t.name}</p>
                        <p className="max-w-[260px] truncate text-xs text-muted" title={t.description}>
                          {t.description || '—'}
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className="px-3 py-3 font-mono text-xs">{t.code}</td>
                  <td className="px-3 py-3">{t.paid ? 'Paid' : 'Unpaid'}</td>
                  <td className="px-3 py-3">{t.backdateDays ? `Up to ${t.backdateDays}d` : 'Not allowed'}</td>
                  <td className="px-3 py-3 tabular-nums">{t.maxDaysPerRequest ?? 'No limit'}</td>
                  <td className="px-3 py-3 tabular-nums">{t.annualAllowance == null ? 'Unlimited' : `${t.annualAllowance} days`}</td>
                  <td className="px-3 py-3 text-right tabular-nums">{used}</td>
                  <td className="px-3 py-3">
                    <Badge tone={t.active ? 'success' : 'neutral'} dot>
                      {t.active ? 'Active' : 'Inactive'}
                    </Badge>
                  </td>
                  <td className="px-5 py-3">
                    <div className="flex justify-end gap-0.5">
                      <button
                        type="button"
                        className={cn(BUTTON, 'hover:bg-brand-50 hover:text-brand-600')}
                        onClick={() => setForm({ mode: 'edit', type: t })}
                        title="Edit"
                        aria-label={`Edit ${t.name}`}
                      >
                        <PencilLine className="size-4" />
                      </button>
                      <button
                        type="button"
                        className={cn(BUTTON, 'hover:bg-amber-50 hover:text-amber-600')}
                        onClick={() => toggle(t)}
                        disabled={lastActive}
                        title={lastActive ? 'At least one type must stay active' : t.active ? 'Deactivate' : 'Activate'}
                        aria-label={`${t.active ? 'Deactivate' : 'Activate'} ${t.name}`}
                      >
                        <Power className="size-4" />
                      </button>
                      <button
                        type="button"
                        className={cn(BUTTON, 'hover:bg-danger/10 hover:text-danger')}
                        onClick={() => setDeleting(t)}
                        disabled={used > 0 || lastActive}
                        title={
                          used > 0
                            ? `Used by ${used} request${used === 1 ? '' : 's'} — deactivate instead`
                            : lastActive
                              ? 'At least one type must stay active'
                              : 'Delete'
                        }
                        aria-label={`Delete ${t.name}`}
                      >
                        <Trash2 className="size-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <p className="border-t border-border px-5 py-3 text-xs text-muted">
        Types used by any request cannot be deleted — deactivate them to stop new requests while keeping history intact.
      </p>

      <LeaveTypeFormModal state={form} onClose={() => setForm(null)} />
      <Modal
        open={!!deleting}
        onClose={() => setDeleting(null)}
        title={`Delete ${deleting?.name}?`}
        description="This type has no requests, so nothing else is affected."
        icon={
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-danger/10 text-danger">
            <Trash2 className="size-5" />
          </span>
        }
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setDeleting(null)}>
              Cancel
            </button>
            <button
              type="button"
              className="btn btn-danger"
              onClick={() => {
                if (!deleting) return
                try {
                  leaveTypeService.remove(deleting.id)
                  toast({ title: 'Leave type deleted', description: deleting.name, tone: 'success' })
                } catch (err) {
                  toast({ title: 'Not allowed', description: err instanceof Error ? err.message : '', tone: 'error' })
                }
                setDeleting(null)
              }}
            >
              <Trash2 className="size-4" /> Delete type
            </button>
          </>
        }
      >
        <p className="text-sm text-muted">Employees will no longer see {deleting?.name} when applying for leave.</p>
      </Modal>
    </section>
  )
}
