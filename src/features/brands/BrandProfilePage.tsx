import { ArrowLeft, Building, CalendarCog, LayoutDashboard, ShieldCheck, UsersRound, Workflow } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { EmptyState } from '@/components/ui/EmptyState'
import { Tabs, type TabItem } from '@/components/ui/Tabs'
import { useBrands } from '@/hooks/useBrands'
import { useEmployees } from '@/hooks/useEmployees'
import { ROUTES } from '@/lib/navigation'
import { getBrandCoverage } from '@/services/coverageService'
import type { Employee } from '@/types/domain'
import { AssignEmployeesModal } from './components/AssignEmployeesModal'
import { ConfirmDialog, type ConfirmRequest } from './components/ConfirmDialog'
import { ProcessRuleModal, type ProcessRuleTarget } from './components/ProcessRuleModal'
import { ResponsibilitiesModal } from './components/ResponsibilitiesModal'
import { useBrandDialogs } from './hooks/useBrandDialogs'
import { BrandHeader } from './profile/BrandHeader'
import { CoverageTab } from './profile/CoverageTab'
import { EmployeesTab } from './profile/EmployeesTab'
import { OperatingRulesTab } from './profile/OperatingRulesTab'
import { OverviewTab } from './profile/OverviewTab'
import { ProcessesTab } from './profile/ProcessesTab'
import { useLeaves } from '@/hooks/useLeaves'
import { useRosterPlans } from '@/hooks/useRoster'

type TabId = 'overview' | 'employees' | 'processes' | 'rules' | 'coverage'
const TAB_IDS: TabId[] = ['overview', 'employees', 'processes', 'rules', 'coverage']

export default function BrandProfilePage() {
  const { brandId } = useParams()
  const navigate = useNavigate()
  const location = useLocation()
  const [params, setParams] = useSearchParams()
  const brands = useBrands()
  const employees = useEmployees()
  // Approved leave changes availability; re-derive when leave records change.
  const leaveRecords = useLeaves()
  const rosterPlans = useRosterPlans()
  const brand = brands.find((b) => b.id === brandId)

  const [assign, setAssign] = useState<{ processId?: string } | null>(null)
  const [responsibilities, setResponsibilities] = useState<Employee | null>(null)
  const [ruleTarget, setRuleTarget] = useState<ProcessRuleTarget>(null)
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null)
  const dialogs = useBrandDialogs({ onDeleted: () => navigate(ROUTES.brands, { replace: true }) })

  const tabParam = params.get('tab') as TabId | null
  const tab: TabId = tabParam && TAB_IDS.includes(tabParam) ? tabParam : 'overview'
  const setTab = (id: TabId) => setParams(id === 'overview' ? {} : { tab: id }, { replace: true })

  // eslint-disable-next-line react-hooks/exhaustive-deps -- leave records and saved rosters feed availability via rosterService
  const coverage = useMemo(() => (brand ? getBrandCoverage(brand, employees) : null), [brand, employees, leaveRecords, rosterPlans])

  const goBack = () => (location.key !== 'default' ? navigate(-1) : navigate(ROUTES.brands))

  if (!brand || !coverage) {
    return (
      <div className="page">
        <div className="card">
          <EmptyState
            icon={Building}
            title="Brand not found"
            description={`No brand with ID “${brandId}” exists. It may have been deleted.`}
            action={
              <Link to={ROUTES.brands} className="btn btn-primary">
                Back to brands
              </Link>
            }
          />
        </div>
      </div>
    )
  }

  const tabs: TabItem<TabId>[] = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'employees', label: 'Employees', icon: UsersRound, count: coverage.assignedCount },
    { id: 'processes', label: 'Processes', icon: Workflow, count: brand.processes.length },
    { id: 'rules', label: 'Operating Rules', icon: CalendarCog },
    { id: 'coverage', label: 'Coverage', icon: ShieldCheck, count: coverage.tracked ? coverage.understaffed.length || undefined : undefined },
  ]

  const openAssign = (processId?: string) => setAssign({ processId })

  return (
    <div className="page">
      <button type="button" onClick={goBack} className="-mb-2 inline-flex w-fit items-center gap-1.5 text-sm font-medium text-muted transition-colors hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden="true" />
        Back to brands
      </button>

      <BrandHeader brand={brand} coverage={coverage} onAssign={() => openAssign()} onEdit={() => dialogs.openEdit(brand)} onDelete={() => dialogs.openDelete(brand)} />

      <div>
        <Tabs tabs={tabs} value={tab} onChange={setTab} label="Brand sections" idPrefix="brand" />
        <div role="tabpanel" id={`brand-panel-${tab}`} aria-labelledby={`brand-tab-${tab}`} className="animate-fade-in pt-6">
          {tab === 'overview' && <OverviewTab brand={brand} coverage={coverage} onOpenTab={setTab} />}
          {tab === 'employees' && (
            <EmployeesTab brand={brand} coverage={coverage} onAssign={openAssign} onEditResponsibilities={setResponsibilities} onConfirm={setConfirm} />
          )}
          {tab === 'processes' && <ProcessesTab brand={brand} coverage={coverage} onAssign={openAssign} onEditRule={setRuleTarget} onConfirm={setConfirm} />}
          {tab === 'rules' && <OperatingRulesTab brand={brand} coverage={coverage} onEditBrand={() => dialogs.openEdit(brand)} onEditRule={setRuleTarget} />}
          {tab === 'coverage' && <CoverageTab brand={brand} coverage={coverage} onAssign={openAssign} />}
        </div>
      </div>

      {dialogs.dialogs}
      <AssignEmployeesModal brand={brand} open={!!assign} processId={assign?.processId} onClose={() => setAssign(null)} />
      <ResponsibilitiesModal brand={brand} employee={responsibilities} onClose={() => setResponsibilities(null)} />
      <ProcessRuleModal brand={brand} target={ruleTarget} onClose={() => setRuleTarget(null)} />
      <ConfirmDialog request={confirm} onClose={() => setConfirm(null)} />
    </div>
  )
}
