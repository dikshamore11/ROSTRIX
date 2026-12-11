import { findPod } from '@/services/catalogService'
import { findEmployee, type BrandCoveragePoint, type DashboardSummary } from '@/services/dashboardService'
import { leaveTypeName } from '@/services/leaveService'
import type { DayStatus, Employee, LeaveRequest } from '@/types/domain'
import { formatMonthKey } from '@/utils/date'
import { downloadCsv, type CsvCell } from '@/utils/exportCsv'

interface ReportInput {
  month: string
  summary: DashboardSummary
  pendingLeaves: number
  availability: Record<DayStatus, Employee[]>
  brands: BrandCoveragePoint[]
  leaves: LeaveRequest[]
}

/** Builds a multi-section CSV snapshot of the dashboard and downloads it. */
export function exportDashboardReport({ month, summary, pendingLeaves, availability, brands, leaves }: ReportInput) {
  const rows: CsvCell[][] = [
    ['ROSTRIX — Operations Dashboard Report'],
    ['Roster period', formatMonthKey(month)],
    ['Generated at', new Date().toLocaleString('en-IN')],
    [],
    ['KEY METRICS'],
    ['Metric', 'Value'],
    ['Total employees', summary.totalEmployees],
    ['Active brands', summary.activeBrands],
    ['Operational pods', summary.operationalPods],
    ['Forecast coverage, next 14 days (%)', summary.coveragePercent],
    ['Pending leave requests', pendingLeaves],
    ['Scheduling conflicts', summary.conflicts],
    [],
    ["TODAY'S AVAILABILITY"],
    ['Status', 'Employees'],
    ['Working', availability.working.length],
    ['Weekly off', availability.weekly_off.length],
    ['Approved leave', availability.leave.length],
    ['Holiday', availability.holiday.length],
    [],
    ['BRAND COVERAGE'],
    ['Brand', 'Coverage (%)', 'Target (%)', 'Status'],
    ...brands.map((b) => [b.name, b.coverage, b.targetCoverage, b.coverage >= b.targetCoverage ? 'On target' : 'Below target']),
    [],
    ['UPCOMING LEAVES'],
    ['Request ID', 'Employee', 'Employee ID', 'Pod', 'Start', 'End', 'Type', 'Status'],
    ...leaves.map((l) => {
      const e = findEmployee(l.employeeId)
      return [l.id, e?.name, l.employeeId, e ? findPod(e.podId)?.name : '', l.startDate, l.endDate, leaveTypeName(l.typeId), l.status]
    }),
  ]

  downloadCsv(`rostrix-dashboard-${month}.csv`, rows)
}
