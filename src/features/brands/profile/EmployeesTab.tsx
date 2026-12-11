import { PencilLine, Search, UserMinus, UserPlus, UsersRound } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Avatar } from '@/components/ui/Avatar'
import { Badge } from '@/components/ui/Badge'
import { EmptyState } from '@/components/ui/EmptyState'
import { Select } from '@/components/ui/Select'
import { useToast } from '@/components/ui/toast-context'
import { EmployeeStatusBadge } from '@/features/employees/components/EmployeeStatusBadge'
import { useEmployees } from '@/hooks/useEmployees'
import { processesFor } from '@/lib/assignments'
import { ROUTES } from '@/lib/navigation'
import { assignmentService } from '@/services/assignmentService'
import { findBrand, findPod, findProcess } from '@/services/catalogService'
import type { BrandCoverage } from '@/services/coverageService'
import { getTodayStatus } from '@/services/rosterService'
import type { Brand, DayStatus, Employee } from '@/types/domain'
import type { ConfirmRequest } from '../components/ConfirmDialog'
import { ProcessBadge } from '../components/ProcessBadge'

interface Props {
  brand: Brand
  coverage: BrandCoverage
  onAssign: (processId?: string) => void
  onEditResponsibilities: (employee: Employee) => void
  onConfirm: (request: ConfirmRequest) => void
}

const TODAY: Record<DayStatus, { label: string; tone: 'success' | 'neutral' | 'warning' | 'info' }> = {
  working: { label: 'Working', tone: 'success' },
  weekly_off: { label: 'Weekly off', tone: 'neutral' },
  leave: { label: 'On leave', tone: 'warning' },
  holiday: { label: 'Holiday', tone: 'info' },
}

const TH = 'px-3 py-3 font-medium whitespace-nowrap'

export function EmployeesTab({ brand, coverage, onAssign, onEditResponsibilities, onConfirm }: Props) {
  const toast = useToast()
  const employees = useEmployees()
  const [query, setQuery] = useState('')
  const [process, setProcess] = useState('')

  const staff = useMemo(() => employees.filter((e) => processesFor(e, brand.id).length > 0), [employees, brand.id])
  const rows = useMemo(() => {
    const terms = query.toLowerCase().trim().split(/\s+/).filter(Boolean)
    return staff
      .filter((e) => !process || processesFor(e, brand.id).includes(process))
      .filter((e) => terms.every((t) => `${e.name} ${e.id} ${e.designation}`.toLowerCase().includes(t)))
      .sort((a, b) => Number(a.status === 'inactive') - Number(b.status === 'inactive') || a.name.localeCompare(b.name))
  }, [staff, process, query, brand.id])

  const confirmRemove = (e: Employee) => {
    const processes = processesFor(e, brand.id)
    // Which processes would drop below their minimum headcount?
    const affected = coverage.processes.filter((p) => processes.includes(p.processId) && e.status !== 'inactive' && p.assigned.length - 1 < p.minStaff)
    onConfirm({
      title: `Remove ${e.name} from ${brand.name}?`,
      description: `They will stop handling ${processes.map((p) => findProcess(p)?.shortName).join(', ')} for this brand.`,
      confirmLabel: 'Remove from brand',
      body: (
        <div className="space-y-2 text-sm">
          {affected.length > 0 ? (
            <p className="rounded-xl border border-danger/20 bg-danger/5 p-3">
              {affected.map((p) => findProcess(p.processId)?.name).join(' and ')} will fall below the minimum of{' '}
              {affected.map((p) => p.minStaff).join(' / ')} assigned employee(s).
            </p>
          ) : (
            <p className="text-muted">Other assigned employees still meet each process minimum.</p>
          )}
          <p className="text-xs text-muted">The employee record and their other brand assignments are not affected.</p>
        </div>
      ),
      onConfirm: async () => {
        await assignmentService.unassign(brand.id, e.id)
        toast({ title: 'Employee removed', description: `${e.name} was removed from ${brand.name}.`, tone: 'success' })
      },
    })
  }

  return (
    <section className="card overflow-hidden">
      <div className="flex flex-col gap-3 border-b border-border p-4 md:flex-row md:items-center">
        <div className="min-w-0 flex-1">
          <h2 className="section-title">Assigned employees</h2>
          <p className="section-subtitle">
            {staff.length} employee{staff.length === 1 ? '' : 's'} · responsibilities per process. Employees can be shared across brands and processes.
          </p>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative sm:w-56">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" aria-hidden="true" />
            <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search assigned…" aria-label="Search assigned employees" className="input h-10 pl-9" />
          </div>
          <Select value={process} onChange={(e) => setProcess(e.target.value)} aria-label="Filter by process" className="h-10" wrapperClassName="sm:w-48">
            <option value="">All processes</option>
            {brand.processes.map((r) => (
              <option key={r.processId} value={r.processId}>
                {findProcess(r.processId)?.name}
              </option>
            ))}
          </Select>
          <button type="button" className="btn btn-primary h-10" onClick={() => onAssign(process || undefined)}>
            <UserPlus className="size-4" /> Assign
          </button>
        </div>
      </div>

      {staff.length === 0 ? (
        <EmptyState
          icon={UsersRound}
          title="No employees assigned"
          description="Assign employees from the existing workforce to start covering this brand's processes."
          action={
            <button type="button" className="btn btn-primary" onClick={() => onAssign()}>
              <UserPlus className="size-4" /> Assign employees
            </button>
          }
        />
      ) : rows.length === 0 ? (
        <EmptyState icon={Search} title="No assigned employees match" description="Try another name or process filter." />
      ) : (
        <div className="relative overflow-x-auto">
          <table className="w-full min-w-[980px] text-left text-sm">
            <thead>
              <tr className="border-b border-border bg-surface-muted/60 text-xs text-muted">
                <th scope="col" className={`${TH} pl-5`}>Employee</th>
                <th scope="col" className={TH}>Pod</th>
                <th scope="col" className={TH}>Responsibilities on {brand.name}</th>
                <th scope="col" className={TH}>Other brands</th>
                <th scope="col" className={TH}>Status</th>
                <th scope="col" className={TH}>Today</th>
                <th scope="col" className={`${TH} pr-5 text-right`}>Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {rows.map((e) => {
                const pod = findPod(e.podId)
                const others = e.assignments.filter((a) => a.brandId !== brand.id)
                const today = getTodayStatus(e)
                return (
                  <tr key={e.id} className="transition-colors hover:bg-brand-50/30">
                    <td className="py-3 pr-3 pl-5">
                      <Link to={`${ROUTES.employees}/${e.id}`} className="group flex items-center gap-3">
                        <Avatar name={e.name} size="md" className={e.status === 'inactive' ? 'opacity-50 grayscale' : undefined} />
                        <span className="min-w-0">
                          <span className="block truncate font-semibold group-hover:text-brand-700">{e.name}</span>
                          <span className="block truncate text-xs text-muted">
                            {e.id} · {e.designation}
                          </span>
                        </span>
                      </Link>
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap">
                      {pod && (
                        <span className="inline-flex items-center gap-1.5">
                          <span className="size-2 rounded-full" style={{ backgroundColor: pod.color }} aria-hidden="true" />
                          {pod.name}
                        </span>
                      )}
                      {e.podId !== brand.podId && <span className="ml-1.5 rounded bg-surface-muted px-1 py-0.5 text-[10px] font-semibold text-muted">Cross-pod</span>}
                    </td>
                    <td className="px-3 py-3">
                      <div className="flex flex-wrap gap-1">
                        {processesFor(e, brand.id).map((p) => (
                          <ProcessBadge key={p} processId={p} full />
                        ))}
                      </div>
                    </td>
                    <td className="px-3 py-3 text-xs text-muted">
                      {others.length === 0 ? 'Dedicated' : others.map((a) => findBrand(a.brandId)?.name ?? a.brandId).join(', ')}
                    </td>
                    <td className="px-3 py-3">
                      <EmployeeStatusBadge status={e.status} />
                    </td>
                    <td className="px-3 py-3">{today ? <Badge tone={TODAY[today].tone}>{TODAY[today].label}</Badge> : <span className="text-xs text-muted">—</span>}</td>
                    <td className="py-3 pr-5 pl-3">
                      <div className="flex justify-end gap-0.5">
                        <button
                          type="button"
                          className="grid size-8 place-items-center rounded-lg text-muted transition-colors hover:bg-brand-50 hover:text-brand-600"
                          onClick={() => onEditResponsibilities(e)}
                          title="Edit responsibilities"
                          aria-label={`Edit ${e.name}'s responsibilities`}
                        >
                          <PencilLine className="size-4" />
                        </button>
                        <button
                          type="button"
                          className="grid size-8 place-items-center rounded-lg text-muted transition-colors hover:bg-danger/10 hover:text-danger"
                          onClick={() => confirmRemove(e)}
                          title="Remove from brand"
                          aria-label={`Remove ${e.name} from ${brand.name}`}
                        >
                          <UserMinus className="size-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
