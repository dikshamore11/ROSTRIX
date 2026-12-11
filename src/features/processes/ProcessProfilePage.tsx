import { ArrowLeft, CalendarCog, CirclePause, Layers, LayoutDashboard, ShieldCheck, Building, UsersRound } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { EmptyState } from '@/components/ui/EmptyState'
import { Tabs, type TabItem } from '@/components/ui/Tabs'
import { AssignEmployeesModal } from '@/features/brands/components/AssignEmployeesModal'
import { ConfirmDialog, type ConfirmRequest } from '@/features/brands/components/ConfirmDialog'
import { ProcessRuleModal } from '@/features/brands/components/ProcessRuleModal'
import { useBrands, useProcesses } from '@/hooks/useBrands'
import { useEmployees } from '@/hooks/useEmployees'
import { ROUTES } from '@/lib/navigation'
import { getProcessOverview } from '@/services/coverageService'
import type { Brand } from '@/types/domain'
import { LinkBrandsModal } from './components/LinkBrandsModal'
import { useProcessDialogs } from './hooks/useProcessDialogs'
import { BrandAssignmentsTab } from './profile/BrandAssignmentsTab'
import { CoverageTab } from './profile/CoverageTab'
import { EmployeesTab } from './profile/EmployeesTab'
import { OperatingRulesTab } from './profile/OperatingRulesTab'
import { OverviewTab } from './profile/OverviewTab'
import { ProcessHeader } from './profile/ProcessHeader'
import { PROCESS_TAB_IDS, type ProcessTabId } from './profile/tabs'
import { useLeaves } from '@/hooks/useLeaves'
import { useRosterPlans } from '@/hooks/useRoster'

export default function ProcessProfilePage() {
  const { processId } = useParams()
  const navigate = useNavigate()
  const location = useLocation()
  const [params, setParams] = useSearchParams()
  const processes = useProcesses()
  const brands = useBrands()
  const employees = useEmployees()
  // Approved leave changes availability; re-derive when leave records change.
  const leaveRecords = useLeaves()
  const rosterPlans = useRosterPlans()
  const process = processes.find((p) => p.id === processId)

  const [linkOpen, setLinkOpen] = useState(false)
  const [assignBrandId, setAssignBrandId] = useState<string | null>(null)
  const [ruleBrandId, setRuleBrandId] = useState<string | null>(null)
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null)
  const dialogs = useProcessDialogs({ onDeleted: () => navigate(ROUTES.processes, { replace: true }) })

  const tabParam = params.get('tab') as ProcessTabId | null
  const tab: ProcessTabId = tabParam && PROCESS_TAB_IDS.includes(tabParam) ? tabParam : 'overview'
  const setTab = (id: ProcessTabId) => setParams(id === 'overview' ? {} : { tab: id }, { replace: true })

  // eslint-disable-next-line react-hooks/exhaustive-deps -- leave records and saved rosters feed availability via rosterService
  const overview = useMemo(() => (process ? getProcessOverview(process.id, process.status === 'active', brands, employees) : null), [process, brands, employees, leaveRecords, rosterPlans])
  const goBack = () => (location.key !== 'default' ? navigate(-1) : navigate(ROUTES.processes))

  if (!process || !overview) {
    return (
      <div className="page">
        <div className="card">
          <EmptyState
            icon={Layers}
            title="Process not found"
            description={`No process with ID “${processId}” exists. It may have been deleted.`}
            action={
              <Link to={ROUTES.processes} className="btn btn-primary">
                Back to processes
              </Link>
            }
          />
        </div>
      </div>
    )
  }

  // Modals always receive the live brand record.
  const assignBrand = brands.find((b) => b.id === assignBrandId)
  const ruleBrand = brands.find((b) => b.id === ruleBrandId)
  const attention = overview.attentionLinks.length

  const tabs: TabItem<ProcessTabId>[] = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'brands', label: 'Brand Assignments', icon: Building, count: overview.links.length },
    { id: 'employees', label: 'Employee Assignments', icon: UsersRound, count: overview.assigned.length },
    { id: 'rules', label: 'Operating Rules', icon: CalendarCog },
    { id: 'coverage', label: 'Coverage', icon: ShieldCheck, count: attention || undefined },
  ]

  const openAssign = (b: Brand) => setAssignBrandId(b.id)
  const openRule = (b: Brand) => setRuleBrandId(b.id)

  return (
    <div className="page">
      <button type="button" onClick={goBack} className="-mb-2 inline-flex w-fit items-center gap-1.5 text-sm font-medium text-muted transition-colors hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden="true" />
        Back to processes
      </button>

      <ProcessHeader process={process} overview={overview} onLinkBrands={() => setLinkOpen(true)} onEdit={() => dialogs.openEdit(process)} onDelete={() => dialogs.openDelete(process)} />

      {process.status === 'inactive' && (
        <div className="flex items-start gap-2.5 rounded-xl border border-border bg-surface-muted/60 p-3.5 text-sm">
          <CirclePause className="mt-0.5 size-4 shrink-0 text-muted" aria-hidden="true" />
          <p>
            <strong>This process is inactive.</strong> Its brand rules and employee assignments are kept, but it carries no staffing requirement and can’t take new brands or
            employees.{' '}
            <button type="button" className="font-semibold text-brand-600 hover:underline" onClick={() => dialogs.openEdit(process)}>
              Edit to reactivate
            </button>
          </p>
        </div>
      )}

      <div>
        <Tabs tabs={tabs} value={tab} onChange={setTab} label="Process sections" idPrefix="process" />
        <div role="tabpanel" id={`process-panel-${tab}`} aria-labelledby={`process-tab-${tab}`} className="animate-fade-in pt-6">
          {tab === 'overview' && <OverviewTab process={process} overview={overview} onOpenTab={setTab} onLinkBrands={() => setLinkOpen(true)} />}
          {tab === 'brands' && (
            <BrandAssignmentsTab process={process} overview={overview} onLinkBrands={() => setLinkOpen(true)} onEditRule={openRule} onAssign={openAssign} onConfirm={setConfirm} />
          )}
          {tab === 'employees' && <EmployeesTab process={process} overview={overview} employees={employees} onAssign={openAssign} onConfirm={setConfirm} />}
          {tab === 'rules' && <OperatingRulesTab process={process} overview={overview} onEditRule={openRule} />}
          {tab === 'coverage' && <CoverageTab process={process} overview={overview} />}
        </div>
      </div>

      {dialogs.dialogs}
      <LinkBrandsModal process={process} open={linkOpen} onClose={() => setLinkOpen(false)} />
      {assignBrand && <AssignEmployeesModal brand={assignBrand} open processId={process.id} onClose={() => setAssignBrandId(null)} />}
      {ruleBrand && <ProcessRuleModal brand={ruleBrand} target={{ mode: 'edit', processId: process.id }} onClose={() => setRuleBrandId(null)} />}
      <ConfirmDialog request={confirm} onClose={() => setConfirm(null)} />
    </div>
  )
}
