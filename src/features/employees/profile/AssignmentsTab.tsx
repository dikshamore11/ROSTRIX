import { Building, Crown, Workflow } from 'lucide-react'
import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { Avatar } from '@/components/ui/Avatar'
import { Badge } from '@/components/ui/Badge'
import { EmptyState } from '@/components/ui/EmptyState'
import { SectionCard } from '@/components/ui/SectionCard'
import { ROUTES } from '@/lib/navigation'
import { BrandLogo } from '@/features/brands/components/BrandLogo'
import { ProcessBadge } from '@/features/brands/components/ProcessBadge'
import { useBrands } from '@/hooks/useBrands'
import { useEmployees } from '@/hooks/useEmployees'
import { findBrand, findPod, findProcess } from '@/services/catalogService'
import { getBrandCoverage } from '@/services/coverageService'
import type { MonthSummary } from '@/services/rosterService'
import type { Employee } from '@/types/domain'
import { cn } from '@/utils/cn'
import { useLeaves } from '@/hooks/useLeaves'
import { useRosterPlans } from '@/hooks/useRoster'

interface Props {
  employee: Employee
  podLead?: Employee
  teammates: Employee[]
  directReports: Employee[]
  monthSummary: MonthSummary
}

export function AssignmentsTab({ employee, podLead, teammates, directReports, monthSummary }: Props) {
  const pod = findPod(employee.podId)
  const maxShifts = Math.max(1, ...Object.values(monthSummary.shiftsByBrand))
  const brands = useBrands()
  const employees = useEmployees()
  // Approved leave changes availability; re-derive when leave records change.
  const leaveRecords = useLeaves()
  const rosterPlans = useRosterPlans()
  const coverageByBrand = useMemo(
    () => new Map(brands.filter((b) => employee.assignments.some((a) => a.brandId === b.id)).map((b) => [b.id, getBrandCoverage(b, employees)])),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- leave records and saved rosters feed availability via rosterService
    [brands, employees, employee.assignments, leaveRecords, rosterPlans],
  )

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
      <div className="space-y-6 xl:col-span-2">
        <SectionCard
          title="Brand assignments"
          description={`${employee.assignments.length} brand${employee.assignments.length === 1 ? '' : 's'} · processes handled and shifts this month`}
        >
          {employee.assignments.length === 0 ? (
            <EmptyState icon={Building} title="No brands assigned" description="Edit the profile or assign them from a brand's Employees tab." />
          ) : (
            <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {employee.assignments.map(({ brandId, processIds }) => {
                const brand = findBrand(brandId)
                if (!brand) return null
                const shifts = monthSummary.shiftsByBrand[brandId] ?? 0
                const coverage = coverageByBrand.get(brandId)
                return (
                  <li key={brandId}>
                    <Link
                      to={`${ROUTES.brands}/${brandId}?tab=employees`}
                      className="block rounded-xl border border-border p-4 transition-colors hover:border-brand-200 hover:bg-surface-muted/40"
                    >
                      <div className="flex items-start gap-3">
                        <BrandLogo brand={brand} />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-semibold">{brand.name}</p>
                          <p className="truncate text-xs text-muted">
                            {brand.id} · {brand.industry}
                          </p>
                        </div>
                        {coverage?.percent != null && (
                          <Badge tone={coverage.onTarget ? 'success' : 'warning'}>{Math.round(coverage.percent)}% cover</Badge>
                        )}
                      </div>
                      <div className="mt-3 flex flex-wrap gap-1.5">
                        {processIds.map((p) => (
                          <ProcessBadge key={p} processId={p} />
                        ))}
                      </div>
                      <div className="mt-4">
                        <div className="mb-1 flex justify-between text-xs">
                          <span className="text-muted">Shifts this month</span>
                          <span className="font-semibold tabular-nums">{shifts}</span>
                        </div>
                        <div className="h-1.5 overflow-hidden rounded-full bg-surface-muted">
                          <div className="h-full rounded-full bg-brand-500" style={{ width: `${(shifts / maxShifts) * 100}%` }} />
                        </div>
                      </div>
                    </Link>
                  </li>
                )
              })}
            </ul>
          )}
        </SectionCard>

        <SectionCard title="Trained processes" description="The first process is the employee's primary skill">
          <ul className="divide-y divide-border">
            {employee.processIds.map((id, i) => (
              <li key={id} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
                <span className={cn('grid size-9 place-items-center rounded-lg', i === 0 ? 'bg-brand-600 text-white' : 'bg-surface-muted text-muted')}>
                  <Workflow className="size-4" aria-hidden="true" />
                </span>
                <span className="flex-1 text-sm font-medium">{findProcess(id)?.name ?? id}</span>
                {i === 0 ? <Badge tone="brand">Primary</Badge> : <Badge>Secondary</Badge>}
              </li>
            ))}
          </ul>
        </SectionCard>
      </div>

      <div className="space-y-6">
        <SectionCard title="Pod & reporting">
          {pod && (
            <div className="rounded-xl p-4 text-white" style={{ background: `linear-gradient(135deg, ${pod.color}, ${pod.color}b3)` }}>
              <p className="text-xs font-medium opacity-80">Operational pod</p>
              <p className="text-lg font-semibold">Pod {pod.name}</p>
              <p className="mt-1 text-xs opacity-90">{teammates.length + 1} active members</p>
            </div>
          )}
          <div className="mt-4">
            <p className="mb-2 text-xs font-semibold tracking-wide text-muted uppercase">Pod lead</p>
            {employee.designation === 'Pod Lead' ? (
              <p className="flex items-center gap-2 text-sm font-medium">
                <Crown className="size-4 text-amber-500" aria-hidden="true" /> {employee.name} leads this pod
              </p>
            ) : podLead ? (
              <PersonLink person={podLead} />
            ) : (
              <p className="text-sm text-warning">No pod lead assigned</p>
            )}
          </div>
          {directReports.length > 0 && (
            <div className="mt-4">
              <p className="mb-2 text-xs font-semibold tracking-wide text-muted uppercase">Direct reports · {directReports.length}</p>
              <ul className="max-h-56 space-y-1 overflow-y-auto">
                {directReports.map((p) => (
                  <li key={p.id}>
                    <PersonLink person={p} />
                  </li>
                ))}
              </ul>
            </div>
          )}
        </SectionCard>

        <SectionCard title="Teammates" description={`Others in Pod ${pod?.name ?? ''}`}>
          {teammates.length === 0 ? (
            <p className="text-sm text-muted">No other active members.</p>
          ) : (
            <ul className="max-h-80 space-y-1 overflow-y-auto">
              {teammates.map((p) => (
                <li key={p.id}>
                  <PersonLink person={p} />
                </li>
              ))}
            </ul>
          )}
        </SectionCard>
      </div>
    </div>
  )
}

function PersonLink({ person }: { person: Employee }) {
  return (
    <Link to={`${ROUTES.employees}/${person.id}`} className="-mx-2 flex items-center gap-3 rounded-lg px-2 py-1.5 transition-colors hover:bg-surface-muted">
      <Avatar name={person.name} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium">{person.name}</span>
        <span className="block truncate text-xs text-muted">{person.designation}</span>
      </span>
    </Link>
  )
}
