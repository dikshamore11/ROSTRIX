import { Check, LoaderCircle, Search, UserPlus, UsersRound } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Avatar } from '@/components/ui/Avatar'
import { Modal } from '@/components/ui/Modal'
import { Select } from '@/components/ui/Select'
import { useToast } from '@/components/ui/toast-context'
import { useEmployees } from '@/hooks/useEmployees'
import { processesFor } from '@/lib/assignments'
import { AssignmentError, assignmentService } from '@/services/assignmentService'
import { findPod, findProcess, getPods } from '@/services/catalogService'
import type { Brand, Employee } from '@/types/domain'
import { cn } from '@/utils/cn'
import { ProcessBadge } from './ProcessBadge'

interface Props {
  brand: Brand
  open: boolean
  /** Pre-selected process (e.g. when opened from a process card). */
  processId?: string
  onClose: () => void
}

export function AssignEmployeesModal({ open, ...rest }: Props) {
  if (!open) return null
  return <AssignEmployeesContent key={`${rest.brand.id}:${rest.processId ?? ''}`} {...rest} />
}

type Availability = { selectable: boolean; note?: string; tone?: 'muted' | 'info' | 'warning' }

function AssignEmployeesContent({ brand, processId, onClose }: Omit<Props, 'open'>) {
  const toast = useToast()
  const employees = useEmployees()
  const activeRules = brand.processes.filter((r) => findProcess(r.processId)?.status !== 'inactive')
  const [processIds, setProcessIds] = useState<string[]>(() => [processId ?? activeRules[0]?.processId].filter((p): p is string => Boolean(p)))
  const [selected, setSelected] = useState<string[]>([])
  const [query, setQuery] = useState('')
  const [pod, setPod] = useState(brand.podId)
  const [trainedOnly, setTrainedOnly] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const availability = (e: Employee): Availability => {
    if (e.status === 'inactive') return { selectable: false, note: 'Inactive', tone: 'muted' }
    const current = processesFor(e, brand.id)
    const missing = processIds.filter((p) => !current.includes(p))
    if (processIds.length && missing.length === 0) return { selectable: false, note: 'Already assigned', tone: 'muted' }
    const untrained = missing.filter((p) => !e.processIds.includes(p))
    if (untrained.length) return { selectable: true, note: `Cross-skill: ${untrained.map((p) => findProcess(p)?.shortName).join(', ')}`, tone: 'warning' }
    if (current.length) return { selectable: true, note: `On ${brand.name} for ${current.map((p) => findProcess(p)?.shortName).join(', ')}`, tone: 'info' }
    return { selectable: true }
  }

  const candidates = useMemo(() => {
    const terms = query.toLowerCase().trim().split(/\s+/).filter(Boolean)
    return employees
      .filter((e) => !pod || e.podId === pod)
      .filter((e) => !trainedOnly || processIds.every((p) => e.processIds.includes(p)))
      .filter((e) => terms.every((t) => `${e.name} ${e.id} ${e.designation}`.toLowerCase().includes(t)))
      .sort((a, b) => Number(a.status === 'inactive') - Number(b.status === 'inactive') || a.name.localeCompare(b.name))
  }, [employees, pod, trainedOnly, processIds, query])

  // Drop selections that became un-selectable after changing processes.
  const validSelected = selected.filter((id) => {
    const e = employees.find((x) => x.id === id)
    return e && availability(e).selectable
  })

  const toggleProcess = (id: string) => {
    setProcessIds((list) => (list.includes(id) ? list.filter((p) => p !== id) : [...list, id]))
    setError(null)
  }
  const toggleEmployee = (id: string) => {
    setSelected((list) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]))
    setError(null)
  }

  const selectableVisible = candidates.filter((e) => availability(e).selectable).map((e) => e.id)
  const allVisibleSelected = selectableVisible.length > 0 && selectableVisible.every((id) => validSelected.includes(id))

  const submit = async () => {
    if (processIds.length === 0) return setError('Select at least one process.')
    if (validSelected.length === 0) return setError('Select at least one employee.')
    setSaving(true)
    try {
      const result = await assignmentService.assign(brand.id, processIds, validSelected)
      const names = processIds.map((p) => findProcess(p)?.shortName).join(' + ')
      const people = validSelected.length - result.skipped.length
      toast({
        title: 'Employees assigned',
        description: `${people} employee${people === 1 ? '' : 's'} assigned to ${names} on ${brand.name}${result.skipped.length ? ` · ${result.skipped.length} skipped` : ''}.`,
        tone: 'success',
      })
      onClose()
    } catch (err) {
      setError(err instanceof AssignmentError ? err.message : 'Could not save assignments.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open
      size="lg"
      onClose={onClose}
      title={`Assign employees · ${brand.name}`}
      description="Pick one or more processes, then the employees who will handle them."
      icon={
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-600">
          <UserPlus className="size-5" />
        </span>
      }
      footer={
        <>
          {error ? (
            <p className="mr-auto self-center text-xs font-medium text-danger" role="alert">
              {error}
            </p>
          ) : (
            <p className="mr-auto self-center text-xs text-muted" role="status">
              {validSelected.length} selected
            </p>
          )}
          <button type="button" className="btn btn-secondary" onClick={onClose} disabled={saving}>
            Cancel
          </button>
          <button type="button" className="btn btn-primary" onClick={() => void submit()} disabled={saving}>
            {saving ? <LoaderCircle className="size-4 animate-spin" /> : <Check className="size-4" />}
            Assign {validSelected.length > 0 && validSelected.length}
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <div>
          <p className="label">Processes</p>
          <div role="group" aria-label="Processes to assign" className="flex flex-wrap gap-2">
            {activeRules.map((r) => {
              const on = processIds.includes(r.processId)
              return (
                <button
                  key={r.processId}
                  type="button"
                  role="checkbox"
                  aria-checked={on}
                  onClick={() => toggleProcess(r.processId)}
                  className={cn(
                    'flex items-center gap-2 rounded-xl border px-3 py-2 text-sm font-medium transition-all',
                    on ? 'border-brand-400 bg-brand-50 text-brand-800 ring-2 ring-brand-500/10' : 'border-border hover:border-brand-200',
                  )}
                >
                  <span className={cn('grid size-4 place-items-center rounded border', on ? 'border-brand-600 bg-brand-600 text-white' : 'border-slate-300')}>
                    {on && <Check className="size-3" strokeWidth={3} />}
                  </span>
                  <ProcessBadge processId={r.processId} />
                  {findProcess(r.processId)?.name}
                </button>
              )
            })}
          </div>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" aria-hidden="true" />
            <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search name, ID or role…" aria-label="Search employees" className="input h-10 pl-9" />
          </div>
          <Select value={pod} onChange={(e) => setPod(e.target.value)} aria-label="Filter by pod" className="h-10" wrapperClassName="sm:w-44">
            <option value="">All pods</option>
            {getPods().map((p) => (
              <option key={p.id} value={p.id}>
                Pod {p.name}
                {p.id === brand.podId ? ' (brand pod)' : ''}
              </option>
            ))}
          </Select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <label className="flex cursor-pointer items-center gap-2 text-muted">
            <input type="checkbox" className="size-4 accent-brand-600" checked={trainedOnly} onChange={(e) => setTrainedOnly(e.target.checked)} />
            Only employees trained on the selected processes
          </label>
          {selectableVisible.length > 0 && (
            <button
              type="button"
              className="font-semibold text-brand-600 hover:underline"
              onClick={() =>
                setSelected((list) => (allVisibleSelected ? list.filter((id) => !selectableVisible.includes(id)) : [...new Set([...list, ...selectableVisible])]))
              }
            >
              {allVisibleSelected ? 'Clear visible' : `Select all ${selectableVisible.length}`}
            </button>
          )}
        </div>

        <ul className="max-h-[42vh] divide-y divide-border overflow-y-auto rounded-xl border border-border" aria-label="Employees">
          {candidates.length === 0 && (
            <li className="flex flex-col items-center gap-1 px-4 py-10 text-center text-sm text-muted">
              <UsersRound className="size-5" aria-hidden="true" />
              No employees match these filters.
            </li>
          )}
          {candidates.map((e) => {
            const a = availability(e)
            const checked = validSelected.includes(e.id)
            return (
              <li key={e.id}>
                <label className={cn('flex items-center gap-3 px-3 py-2.5', a.selectable ? 'cursor-pointer hover:bg-surface-muted/60' : 'cursor-not-allowed opacity-60', checked && 'bg-brand-50/60')}>
                  <input type="checkbox" className="size-4 accent-brand-600" checked={checked} disabled={!a.selectable} onChange={() => toggleEmployee(e.id)} />
                  <Avatar name={e.name} size="sm" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{e.name}</span>
                    <span className="block truncate text-xs text-muted">
                      {e.id} · {e.designation} · Pod {findPod(e.podId)?.name}
                      {e.status === 'on_leave' && ' · On leave'}
                    </span>
                  </span>
                  <span className="hidden flex-wrap justify-end gap-1 sm:flex">
                    {e.processIds.slice(0, 3).map((p) => (
                      <ProcessBadge key={p} processId={p} />
                    ))}
                  </span>
                  {a.note && (
                    <span
                      className={cn(
                        'shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-semibold whitespace-nowrap',
                        a.tone === 'warning' ? 'bg-warning/15 text-amber-700' : a.tone === 'info' ? 'bg-info/10 text-info' : 'bg-surface-muted text-muted',
                      )}
                    >
                      {a.note}
                    </span>
                  )}
                </label>
              </li>
            )
          })}
        </ul>
        <p className="text-[11px] text-muted">Cross-skilled processes are added to the employee’s trained processes automatically.</p>
      </div>
    </Modal>
  )
}
