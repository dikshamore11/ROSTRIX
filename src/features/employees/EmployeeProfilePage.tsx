import { ArrowLeft, CalendarRange, LayoutDashboard, Network, Plane, UserX } from 'lucide-react'
import { useMemo } from 'react'
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { EmptyState } from '@/components/ui/EmptyState'
import { Tabs, type TabItem } from '@/components/ui/Tabs'
import { useEmployees } from '@/hooks/useEmployees'
import { ROUTES } from '@/lib/navigation'
import { getLeavesForEmployee } from '@/services/leaveService'
import { getMonthRoster, getUpcomingRoster, summariseMonth } from '@/services/rosterService'
import { toIsoDate } from '@/utils/date'
import { useEmployeeDialogs } from './hooks/useEmployeeDialogs'
import { AssignmentsTab } from './profile/AssignmentsTab'
import { AvailabilityTab } from './profile/AvailabilityTab'
import { LeaveHistoryTab } from './profile/LeaveHistoryTab'
import { OverviewTab } from './profile/OverviewTab'
import { ProfileHeader } from './profile/ProfileHeader'
import { useLeaves } from '@/hooks/useLeaves'
import { useRosterPlans } from '@/hooks/useRoster'

type TabId = 'overview' | 'assignments' | 'availability' | 'leaves'
const TAB_IDS: TabId[] = ['overview', 'assignments', 'availability', 'leaves']

export default function EmployeeProfilePage() {
  const { employeeId } = useParams()
  const navigate = useNavigate()
  const location = useLocation()
  const [params, setParams] = useSearchParams()
  const employees = useEmployees()
  // Approved leave changes availability; re-derive when leave records change.
  const leaveRecords = useLeaves()
  const rosterPlans = useRosterPlans()
  const employee = employees.find((e) => e.id === employeeId)

  const dialogs = useEmployeeDialogs({ onDeleted: () => navigate(ROUTES.employees, { replace: true }) })

  const tabParam = params.get('tab') as TabId | null
  const tab: TabId = tabParam && TAB_IDS.includes(tabParam) ? tabParam : 'overview'
  const setTab = (id: TabId) => setParams(id === 'overview' ? {} : { tab: id }, { replace: true })

  const data = useMemo(() => {
    if (!employee) return null
    const now = new Date()
    const todayIso = toIsoDate(now)
    const leaves = getLeavesForEmployee(employee.id)
    return {
      podLead: employee.podLeadId ? employees.find((e) => e.id === employee.podLeadId) : undefined,
      teammates: employees.filter((e) => e.podId === employee.podId && e.id !== employee.id && e.status !== 'inactive'),
      directReports: employees.filter((e) => e.podLeadId === employee.id && e.status !== 'inactive'),
      monthSummary: summariseMonth(getMonthRoster(employee, now.getFullYear(), now.getMonth())),
      monthLabel: now.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' }),
      week: getUpcomingRoster(employee, 7),
      leaves,
      upcomingLeaves: leaves.filter((l) => l.endDate >= todayIso && l.status !== 'rejected').sort((a, b) => a.startDate.localeCompare(b.startDate)),
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps -- leave records and saved rosters feed availability via rosterService
  }, [employee, employees, leaveRecords, rosterPlans])

  // Return to the directory with its filters intact when we came from it.
  const goBack = () => (location.key !== 'default' ? navigate(-1) : navigate(ROUTES.employees))

  if (!employee || !data) {
    return (
      <div className="page">
        <div className="card">
          <EmptyState
            icon={UserX}
            title="Employee not found"
            description={`No employee with ID “${employeeId}” exists. They may have been deleted.`}
            action={
              <Link to={ROUTES.employees} className="btn btn-primary">
                Back to directory
              </Link>
            }
          />
        </div>
      </div>
    )
  }

  const tabs: TabItem<TabId>[] = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'assignments', label: 'Assignments', icon: Network, count: employee.assignments.length },
    { id: 'availability', label: 'Availability', icon: CalendarRange },
    { id: 'leaves', label: 'Leave History', icon: Plane, count: data.leaves.length },
  ]

  return (
    <div className="page">
      <button type="button" onClick={goBack} className="-mb-2 inline-flex w-fit items-center gap-1.5 text-sm font-medium text-muted transition-colors hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden="true" />
        Back to employees
      </button>

      <ProfileHeader employee={employee} onEdit={() => dialogs.openEdit(employee)} onDelete={() => dialogs.openDelete(employee)} />

      <div>
        <Tabs tabs={tabs} value={tab} onChange={setTab} label="Employee profile sections" idPrefix="profile" />
        <div role="tabpanel" id={`profile-panel-${tab}`} aria-labelledby={`profile-tab-${tab}`} className="animate-fade-in pt-6">
          {tab === 'overview' && (
            <OverviewTab
              employee={employee}
              podLead={data.podLead}
              monthSummary={data.monthSummary}
              monthLabel={data.monthLabel}
              week={data.week}
              upcomingLeaves={data.upcomingLeaves}
              onShowAvailability={() => setTab('availability')}
            />
          )}
          {tab === 'assignments' && (
            <AssignmentsTab employee={employee} podLead={data.podLead} teammates={data.teammates} directReports={data.directReports} monthSummary={data.monthSummary} />
          )}
          {tab === 'availability' && <AvailabilityTab employee={employee} />}
          {tab === 'leaves' && <LeaveHistoryTab leaves={data.leaves} employeeId={employee.id} />}
        </div>
      </div>

      {dialogs.dialogs}
    </div>
  )
}
