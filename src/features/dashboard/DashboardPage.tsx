import { useMemo, useState } from 'react'
import { useToast } from '@/components/ui/toast-context'
import { useBrands } from '@/hooks/useBrands'
import { useEmployees } from '@/hooks/useEmployees'
import { getPods } from '@/services/catalogService'
import {
  countPendingLeaves,
  findEmployee,
  getActivity,
  getAlerts,
  getAvailabilityByStatus,
  getBrandCoverage,
  getCoverageMap,
  getDashboardSummary,
  getProcessDistribution,
  getWeeklyAttendance,
  getWorkforceAllocation,
} from '@/services/dashboardService'
import { useLeaveDialogs } from '@/features/leaves/hooks/useLeaveDialogs'
import { useLeaves } from '@/hooks/useLeaves'
import { useRosterPlans } from '@/hooks/useRoster'
import { leaveTypeName } from '@/services/leaveService'
import type { ActivityItem, LeaveRequest } from '@/types/domain'
import { addDays, formatMonthKey, toIsoDate, toMonthKey } from '@/utils/date'
import { AttentionRequired } from './components/alerts/AttentionRequired'
import { AvailabilityOverview } from './components/AvailabilityOverview'
import { AttendanceTrendChart } from './components/charts/AttendanceTrendChart'
import { BrandCoverageChart } from './components/charts/BrandCoverageChart'
import { ProcessDistributionChart } from './components/charts/ProcessDistributionChart'
import { WorkforceAllocationChart } from './components/charts/WorkforceAllocationChart'
import { DashboardHeader } from './components/DashboardHeader'
import { GenerateRosterModal } from './components/GenerateRosterModal'
import { KpiGrid } from './components/KpiGrid'
import { RecentActivity } from './components/RecentActivity'
import { UpcomingLeavesTable } from './components/UpcomingLeavesTable'
import { exportDashboardReport } from './exportDashboardReport'

export default function DashboardPage() {
  const toast = useToast()
  const employees = useEmployees()
  const brands = useBrands()
  const [month, setMonth] = useState(() => toMonthKey(new Date()))
  const allLeaves = useLeaves()
  const rosterPlans = useRosterPlans()
  const [activity, setActivity] = useState<ActivityItem[]>(getActivity)
  const [rosterModalOpen, setRosterModalOpen] = useState(false)

  // Employee-derived metrics recompute whenever the directory changes.
  const data = useMemo(() => {
    const coverage = getCoverageMap(brands, employees)
    return {
      summary: getDashboardSummary(employees, brands, coverage),
      allocation: getWorkforceAllocation(employees),
      attendance: getWeeklyAttendance(),
      brandCoverage: getBrandCoverage(brands, coverage),
      processDistribution: getProcessDistribution(employees),
      pods: getPods(),
      availability: getAvailabilityByStatus(employees),
      alerts: getAlerts(brands, coverage),
    }
    // Leave approvals change availability and coverage.
  // eslint-disable-next-line react-hooks/exhaustive-deps -- leave records and saved rosters feed availability via rosterService
  }, [employees, brands, allLeaves, rosterPlans])

  // Pending + approved leave overlapping the next 3 weeks (live from the leave store).
  const leaves = useMemo(() => {
    const today = toIsoDate(new Date())
    const horizon = toIsoDate(addDays(new Date(), 21))
    return allLeaves
      .filter((l) => l.status !== 'rejected' && l.endDate >= today && l.startDate <= horizon)
      .sort((a, b) => a.startDate.localeCompare(b.startDate))
  }, [allLeaves])

  const monthLabel = formatMonthKey(month)
  const pendingLeaves = countPendingLeaves(allLeaves)

  const handleMonthChange = (value: string) => {
    setMonth(value)
    toast({ title: 'Roster period updated', description: `Dashboard actions now target ${formatMonthKey(value)}.` })
  }

  // Decisions go through the shared approval dialog (comments, impact, persistence).
  const leaveDialogs = useLeaveDialogs({
    onDecided: (leave: LeaveRequest) => {
      const name = findEmployee(leave.employeeId)?.name ?? leave.employeeId
      setActivity((list) => [
        {
          id: `ac-${Date.now()}`,
          type: 'leave',
          actor: 'Operations Manager',
          action: `${leave.status} ${leaveTypeName(leave.typeId).toLowerCase()} for`,
          target: name,
          timestamp: new Date().toISOString(),
        },
        ...list,
      ])
    },
  })

  const handleExport = () => {
    exportDashboardReport({ month, summary: data.summary, pendingLeaves, availability: data.availability, brands: data.brandCoverage, leaves })
    toast({ title: 'Report exported', description: `rostrix-dashboard-${month}.csv has been downloaded.`, tone: 'success' })
  }

  return (
    <div className="page">
      <DashboardHeader month={month} onMonthChange={handleMonthChange} onGenerateRoster={() => setRosterModalOpen(true)} onExportReport={handleExport} />

      <KpiGrid summary={data.summary} pendingLeaves={pendingLeaves} />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <AttendanceTrendChart data={data.attendance} className="lg:col-span-2" />
        <WorkforceAllocationChart data={data.allocation} />
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <BrandCoverageChart data={data.brandCoverage} monthLabel={monthLabel} />
        <ProcessDistributionChart data={data.processDistribution} pods={data.pods} />
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-5">
        <AvailabilityOverview groups={data.availability} className="xl:col-span-3" />
        <AttentionRequired alerts={data.alerts} className="xl:col-span-2" />
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <UpcomingLeavesTable leaves={leaves} onDecision={leaveDialogs.openDecision} onView={leaveDialogs.openView} className="xl:col-span-2" />
        <RecentActivity items={activity} />
      </div>

      {leaveDialogs.dialogs}

      <GenerateRosterModal
        open={rosterModalOpen}
        onClose={() => setRosterModalOpen(false)}
        month={month}
        monthLabel={monthLabel}
        summary={data.summary}
        pendingLeaves={pendingLeaves}
      />
    </div>
  )
}
