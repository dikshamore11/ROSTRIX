import { ArrowLeft, Boxes, Building, CalendarCheck, CirclePause, History, LayoutDashboard, UsersRound, Workflow } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { EmptyState } from '@/components/ui/EmptyState'
import { Tabs, type TabItem } from '@/components/ui/Tabs'
import { useBrands, useProcesses } from '@/hooks/useBrands'
import { useEmployees } from '@/hooks/useEmployees'
import { usePodActivity, usePods } from '@/hooks/usePods'
import { ROUTES } from '@/lib/navigation'
import { getCoverageMap } from '@/services/coverageService'
import { getPodAvailability, getPodOverview } from '@/services/podMetrics'
import type { Employee } from '@/types/domain'
import { AddMembersModal } from './components/AddMembersModal'
import { BrandAllocationModal, type BrandAllocationTarget } from './components/BrandAllocationModal'
import { LeadModal } from './components/LeadModal'
import { TransferModal } from './components/TransferModal'
import { usePodDialogs } from './hooks/usePodDialogs'
import { ActivityTab } from './profile/ActivityTab'
import { AvailabilityTab } from './profile/AvailabilityTab'
import { BrandsTab } from './profile/BrandsTab'
import { OverviewTab } from './profile/OverviewTab'
import { PodHeader } from './profile/PodHeader'
import { ProcessesTab } from './profile/ProcessesTab'
import { POD_TAB_IDS, type PodTabId } from './profile/tabs'
import { TeamTab } from './profile/TeamTab'
import { useLeaves } from '@/hooks/useLeaves'
import { useRosterPlans } from '@/hooks/useRoster'

export default function PodProfilePage() {
  const { podId } = useParams()
  const navigate = useNavigate()
  const location = useLocation()
  const [params, setParams] = useSearchParams()
  const pods = usePods()
  const brands = useBrands()
  const employees = useEmployees()
  // Approved leave changes availability; re-derive when leave records change.
  const leaveRecords = useLeaves()
  const rosterPlans = useRosterPlans()
  const processes = useProcesses()
  const activity = usePodActivity()
  const pod = pods.find((p) => p.id === podId)

  const [addOpen, setAddOpen] = useState(false)
  const [lead, setLead] = useState<{ employeeId?: string } | null>(null)
  const [transfer, setTransfer] = useState<{ employee: Employee; mode: 'transfer' | 'remove' } | null>(null)
  const [brandTarget, setBrandTarget] = useState<BrandAllocationTarget>(null)
  const dialogs = usePodDialogs({ onDeleted: () => navigate(ROUTES.pods, { replace: true }) })

  const tabParam = params.get('tab') as PodTabId | null
  const tab: PodTabId = tabParam && POD_TAB_IDS.includes(tabParam) ? tabParam : 'overview'
  const setTab = (id: PodTabId) => setParams(id === 'overview' ? {} : { tab: id }, { replace: true })

  const data = useMemo(() => {
    if (!pod) return null
    const coverageMap = getCoverageMap(brands, employees)
    return { coverageMap, overview: getPodOverview(pod, employees, brands, coverageMap), days: getPodAvailability(pod, employees, brands, coverageMap) }
  // eslint-disable-next-line react-hooks/exhaustive-deps -- leave records and saved rosters feed availability via rosterService
  }, [pod, brands, employees, leaveRecords, rosterPlans])
  const entries = useMemo(() => activity.filter((a) => a.podId === podId).sort((a, b) => b.at.localeCompare(a.at)), [activity, podId])

  const goBack = () => (location.key !== 'default' ? navigate(-1) : navigate(ROUTES.pods))

  if (!pod || !data) {
    return (
      <div className="page">
        <div className="card">
          <EmptyState
            icon={Boxes}
            title="Pod not found"
            description={`No pod with ID “${podId}” exists. It may have been deleted.`}
            action={
              <Link to={ROUTES.pods} className="btn btn-primary">
                Back to pods
              </Link>
            }
          />
        </div>
      </div>
    )
  }

  const { overview, coverageMap, days } = data
  const tabs: TabItem<PodTabId>[] = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'team', label: 'Team Members', icon: UsersRound, count: overview.members.length },
    { id: 'brands', label: 'Brands', icon: Building, count: overview.brands.length },
    { id: 'processes', label: 'Processes', icon: Workflow, count: overview.processIds.length },
    { id: 'availability', label: 'Availability', icon: CalendarCheck, count: days[0].shortfall || undefined },
    { id: 'activity', label: 'Activity', icon: History },
  ]

  return (
    <div className="page">
      <button type="button" onClick={goBack} className="-mb-2 inline-flex w-fit items-center gap-1.5 text-sm font-medium text-muted transition-colors hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden="true" />
        Back to pods
      </button>

      <PodHeader overview={overview} onAddMembers={() => setAddOpen(true)} onChangeLead={() => setLead({})} onEdit={() => dialogs.openEdit(pod)} onDelete={() => dialogs.openDelete(pod)} />

      {pod.status === 'inactive' && (
        <div className="flex items-start gap-2.5 rounded-xl border border-border bg-surface-muted/60 p-3.5 text-sm">
          <CirclePause className="mt-0.5 size-4 shrink-0 text-muted" aria-hidden="true" />
          <p>
            <strong>This pod is inactive.</strong> Its members and brands are kept, but it can’t take new members, brands or a new lead.{' '}
            <button type="button" className="font-semibold text-brand-600 hover:underline" onClick={() => dialogs.openEdit(pod)}>
              Edit to reactivate
            </button>
          </p>
        </div>
      )}

      <div>
        <Tabs tabs={tabs} value={tab} onChange={setTab} label="Pod sections" idPrefix="pod" />
        <div role="tabpanel" id={`pod-panel-${tab}`} aria-labelledby={`pod-tab-${tab}`} className="animate-fade-in pt-6">
          {tab === 'overview' && <OverviewTab overview={overview} coverageMap={coverageMap} onOpenTab={setTab} onChangeLead={() => setLead({})} />}
          {tab === 'team' && (
            <TeamTab
              overview={overview}
              brands={brands}
              employees={employees}
              onAddMembers={() => setAddOpen(true)}
              onTransfer={(employee) => setTransfer({ employee, mode: 'transfer' })}
              onRemove={(employee) => setTransfer({ employee, mode: 'remove' })}
              onMakeLead={(e) => setLead({ employeeId: e.id })}
            />
          )}
          {tab === 'brands' && <BrandsTab overview={overview} employees={employees} coverageMap={coverageMap} onAllocate={() => setBrandTarget({ mode: 'in' })} onMove={(brand) => setBrandTarget({ mode: 'out', brand })} />}
          {tab === 'processes' && <ProcessesTab overview={overview} processes={processes} coverageMap={coverageMap} onEdit={() => dialogs.openEdit(pod)} />}
          {tab === 'availability' && <AvailabilityTab overview={overview} days={days} />}
          {tab === 'activity' && <ActivityTab entries={entries} />}
        </div>
      </div>

      {dialogs.dialogs}
      <AddMembersModal pod={pod} open={addOpen} onClose={() => setAddOpen(false)} />
      <LeadModal pod={pod} open={!!lead} employeeId={lead?.employeeId} onClose={() => setLead(null)} />
      <TransferModal employee={transfer?.employee ?? null} mode={transfer?.mode} onClose={() => setTransfer(null)} />
      <BrandAllocationModal pod={pod} target={brandTarget} onClose={() => setBrandTarget(null)} />
    </div>
  )
}
