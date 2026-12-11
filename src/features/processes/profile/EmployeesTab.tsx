import { UserPlus, UsersRound, X } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Avatar } from '@/components/ui/Avatar'
import { Badge } from '@/components/ui/Badge'
import { EmptyState } from '@/components/ui/EmptyState'
import { BrandLogo } from '@/features/brands/components/BrandLogo'
import type { ConfirmRequest } from '@/features/brands/components/ConfirmDialog'
import { processesFor } from '@/lib/assignments'
import { ROUTES } from '@/lib/navigation'
import { EMPLOYMENT_STATUS } from '@/lib/workforce'
import { assignmentService } from '@/services/assignmentService'
import { findPod } from '@/services/catalogService'
import type { ProcessOverview } from '@/services/coverageService'
import type { Brand, Employee, Process } from '@/types/domain'

interface Props {
  process: Process
  overview: ProcessOverview
  employees: Employee[]
  onAssign: (brand: Brand) => void
  onConfirm: (request: ConfirmRequest) => void
}

const TH = 'px-3 py-3 font-medium whitespace-nowrap'

export function EmployeesTab({ process, overview, employees, onAssign, onConfirm }: Props) {
  const inactive = process.status === 'inactive'
  // Read straight from employee records (includes inactive people so they can be unassigned).
  const onBrand = (brandId: string) => employees.filter((e) => processesFor(e, brandId).includes(process.id)).sort((a, b) => a.name.localeCompare(b.name))
  const people = employees
    .map((e) => ({ employee: e, brands: overview.links.filter((l) => processesFor(e, l.brand.id).includes(process.id)).map((l) => l.brand) }))
    .filter((r) => r.brands.length > 0)
    .sort((a, b) => b.brands.length - a.brands.length || a.employee.name.localeCompare(b.employee.name))
  const trainedIdle = employees.filter((e) => e.status !== 'inactive' && e.processIds.includes(process.id) && !people.some((p) => p.employee.id === e.id))

  const unassign = (brand: Brand, employee: Employee) =>
    onConfirm({
      title: `Unassign ${employee.name}?`,
      description: `${employee.name} will stop handling ${process.shortName} for ${brand.name}.`,
      body: <p className="text-sm text-muted">Other brands, other processes and their trained skills are not affected.</p>,
      confirmLabel: 'Unassign',
      onConfirm: () => assignmentService.unassign(brand.id, employee.id, process.id),
    })

  if (overview.links.length === 0) {
    return (
      <div className="card">
        <EmptyState icon={UsersRound} title="No brands run this process" description="Employees are assigned per brand. Assign a brand first." />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 2xl:grid-cols-3">
        {overview.links.map((l) => {
          const staff = onBrand(l.brand.id)
          const short = l.tracked && staff.filter((e) => e.status !== 'inactive').length < l.coverage.recommended
          return (
            <section key={l.brand.id} className="card flex flex-col" aria-label={`${l.brand.name} employees`}>
              <header className="flex items-center gap-3 border-b border-border px-4 py-3">
                <BrandLogo brand={l.brand} size="sm" />
                <div className="min-w-0 flex-1">
                  <Link to={`${ROUTES.brands}/${l.brand.id}?tab=employees`} className="block truncate text-sm font-semibold hover:text-brand-700">
                    {l.brand.name}
                  </Link>
                  <p className={short ? 'text-xs font-medium text-danger' : 'text-xs text-muted'}>
                    {staff.length} assigned · {l.coverage.recommended} recommended · min {l.coverage.minStaff}/day
                  </p>
                </div>
                <button
                  type="button"
                  className="btn btn-secondary h-8 px-2.5 text-xs"
                  onClick={() => onAssign(l.brand)}
                  disabled={inactive}
                  title={inactive ? 'Process is inactive' : undefined}
                  aria-label={`Assign employees to ${process.shortName} on ${l.brand.name}`}
                >
                  <UserPlus className="size-3.5" /> Assign
                </button>
              </header>
              {staff.length === 0 ? (
                <p className="px-4 py-6 text-center text-sm font-medium text-danger">Nobody assigned yet</p>
              ) : (
                <ul className="divide-y divide-border">
                  {staff.map((e) => (
                    <li key={e.id} className="flex items-center gap-3 px-4 py-2.5">
                      <Avatar name={e.name} size="sm" />
                      <div className="min-w-0 flex-1">
                        <Link to={`${ROUTES.employees}/${e.id}`} className="block truncate text-sm font-medium hover:text-brand-700">
                          {e.name}
                        </Link>
                        <p className="truncate text-xs text-muted">
                          {e.designation} · Pod {findPod(e.podId)?.name}
                        </p>
                      </div>
                      {e.status !== 'active' && <Badge tone={EMPLOYMENT_STATUS[e.status].tone}>{EMPLOYMENT_STATUS[e.status].label}</Badge>}
                      <button
                        type="button"
                        className="grid size-7 place-items-center rounded-lg text-muted hover:bg-danger/10 hover:text-danger"
                        onClick={() => unassign(l.brand, e)}
                        title="Unassign"
                        aria-label={`Unassign ${e.name} from ${l.brand.name}`}
                      >
                        <X className="size-4" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )
        })}
      </div>

      <section className="card overflow-hidden">
        <header className="border-b border-border px-5 py-4">
          <h2 className="section-title">Everyone on {process.shortName}</h2>
          <p className="section-subtitle">
            {people.length} employee{people.length === 1 ? '' : 's'} across brands
            {trainedIdle.length > 0 && ` · ${trainedIdle.length} more trained but not assigned (${trainedIdle.map((e) => e.name).join(', ')})`}
          </p>
        </header>
        {people.length === 0 ? (
          <p className="px-5 py-6 text-sm text-muted">No one is assigned to this process yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead>
                <tr className="border-b border-border bg-surface-muted/60 text-xs text-muted">
                  <th scope="col" className={`${TH} pl-5`}>Employee</th>
                  <th scope="col" className={TH}>Pod</th>
                  <th scope="col" className={TH}>Brands on {process.shortName}</th>
                  <th scope="col" className={TH}>Skill</th>
                  <th scope="col" className={`${TH} pr-5`}>Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {people.map(({ employee: e, brands }) => (
                  <tr key={e.id}>
                    <td className="py-2.5 pr-3 pl-5">
                      <Link to={`${ROUTES.employees}/${e.id}?tab=assignments`} className="flex items-center gap-2.5 font-medium hover:text-brand-700">
                        <Avatar name={e.name} size="sm" />
                        <span className="truncate">{e.name}</span>
                      </Link>
                    </td>
                    <td className="px-3 py-2.5 text-muted">{findPod(e.podId)?.name}</td>
                    <td className="px-3 py-2.5">
                      <div className="flex flex-wrap gap-1">
                        {brands.map((b) => (
                          <Badge key={b.id}>{b.name}</Badge>
                        ))}
                      </div>
                    </td>
                    <td className="px-3 py-2.5">
                      <Badge tone={e.processIds[0] === process.id ? 'brand' : 'neutral'}>{e.processIds[0] === process.id ? 'Primary skill' : 'Secondary skill'}</Badge>
                    </td>
                    <td className="py-2.5 pr-5 pl-3">
                      <Badge tone={EMPLOYMENT_STATUS[e.status].tone} dot>
                        {EMPLOYMENT_STATUS[e.status].label}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}
