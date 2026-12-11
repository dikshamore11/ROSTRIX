import { Activity, Download, Gauge, Printer, UserCheck, UserMinus, Users } from 'lucide-react'
import { useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { PageHeader } from '@/components/shared/PageHeader'
import { useToast } from '@/components/ui/toast-context'
import { KpiCard } from '@/features/dashboard/components/KpiCard'
import { useBrands, useProcesses } from '@/hooks/useBrands'
import { useEmployees } from '@/hooks/useEmployees'
import { useLeaves, useLeaveTypes } from '@/hooks/useLeaves'
import { usePods } from '@/hooks/usePods'
import { useSettings } from '@/hooks/useSettings'
import { ROUTES } from '@/lib/navigation'
import {
  coverageAnalytics,
  distribution,
  filterBrands,
  filterEmployees,
  leaveAnalytics,
  monthlyAttendance,
  workforceAnalytics,
} from '@/services/analyticsService'
import { downloadCsv } from '@/utils/exportCsv'
import { AnalyticsFilterBar } from './components/AnalyticsFilterBar'
import { AttendanceTrend, MonthlyTrend } from './components/AttendanceCharts'
import { CoveragePanel, DistributionPanel, LeavePanel } from './components/BreakdownPanels'
import { useAnalyticsFilters } from './hooks/useAnalyticsFilters'

const fmtPct = (v: number | null) => (v === null ? '—' : `${v}%`)

export default function AnalyticsPage() {
  const navigate = useNavigate()
  const toast = useToast()
  const settings = useSettings()
  const filterState = useAnalyticsFilters()
  const { filters } = filterState

  const employees = useEmployees()
  const brands = useBrands()
  const processes = useProcesses()
  const pods = usePods()
  const leaves = useLeaves()
  const leaveTypes = useLeaveTypes()

  const scoped = useMemo(() => filterEmployees(employees, filters), [employees, filters])
  const workforce = useMemo(() => workforceAnalytics(employees, filters), [employees, filters])
  const monthly = useMemo(
    () =>
      monthlyAttendance(
        scoped.filter((e) => e.status !== 'inactive'),
        filters.to,
      ),
    [scoped, filters.to],
  )
  const dist = useMemo(() => distribution(scoped, pods, brands, processes, filters), [scoped, pods, brands, processes, filters])
  // `coverageTarget` is a dependency so coverage recomputes when the setting changes.
  const target = settings.roster.coverageTarget
  const coverage = useMemo(
    () => ({ ...coverageAnalytics(filterBrands(brands, filters), employees, processes, filters.processId), target }),
    [brands, employees, processes, filters, target],
  )
  const leave = useMemo(() => leaveAnalytics(leaves, scoped, leaveTypes, filters.from, filters.to), [leaves, scoped, leaveTypes, filters.from, filters.to])

  const k = workforce.kpis
  const headcount = scoped.filter((e) => e.status !== 'inactive').length

  const exportCsv = () => {
    downloadCsv(`rostrix-analytics-${filters.from}-to-${filters.to}.csv`, [
      ['ROSTRIX analytics', `${filters.from} to ${filters.to}`],
      [],
      ['Metric', 'Value'],
      ['Total employees', k.total],
      ['Active employees', k.active],
      ['Avg. absent or on leave per day', k.avgAbsentPerDay],
      ['Attendance rate %', k.attendanceRate],
      ['Utilisation %', k.utilisation],
      ['Coverage (14-day forecast) %', coverage.average === null ? '' : Math.round(coverage.average)],
      [],
      ['Period', 'Present', 'Scheduled', 'Absent', 'On leave', 'Weekly off', 'Attendance rate %'],
      ...workforce.series.map((p) => [p.label, p.present, p.scheduled, p.absent, p.leave, p.weeklyOff, p.rate]),
      [],
      ['Understaffed process', 'Brand', 'Coverage %', 'Assigned', 'Recommended'],
      ...coverage.understaffed.map((u) => [u.processName, u.brandName, u.percent === null ? '' : Math.round(u.percent), u.assigned, u.recommended]),
    ])
    toast({ title: 'Analytics exported', description: 'The CSV has been downloaded.', tone: 'success' })
  }

  return (
    <div className="page">
      <PageHeader
        title="Analytics"
        description="Attendance, utilisation, staffing coverage and leave — calculated live from your employees, rosters and leave records."
        actions={
          <>
            <button type="button" className="btn btn-secondary h-10 rounded-xl shadow-card" onClick={() => window.print()}>
              <Printer className="size-4" />
              <span className="hidden sm:inline">Print</span>
            </button>
            <button
              type="button"
              className="btn btn-primary h-10 rounded-xl bg-linear-to-r from-brand-600 to-violet-600 shadow-md shadow-brand-600/25 hover:from-brand-700 hover:to-violet-700"
              onClick={exportCsv}
            >
              <Download className="size-4" />
              Export CSV
            </button>
          </>
        }
      />

      <AnalyticsFilterBar state={filterState} />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label="Total employees"
          value={String(k.total)}
          description={`${k.newJoiners} joined in range · ${k.inactive} inactive`}
          icon={Users}
          tone="brand"
          actionLabel="View employees"
          onClick={() => navigate(ROUTES.employees)}
        />
        <KpiCard
          label="Active employees"
          value={String(k.active)}
          description={`${k.onLeaveStatus} on extended leave`}
          icon={UserCheck}
          tone="emerald"
          progress={k.total ? Math.round((k.active / k.total) * 100) : 0}
          actionLabel="View employees"
          onClick={() => navigate(ROUTES.employees)}
        />
        <KpiCard
          label="Absent per day"
          value={String(k.avgAbsentPerDay)}
          description={`Avg. absent or on leave · ${k.absentToday} today`}
          icon={UserMinus}
          tone="rose"
          actionLabel="Open leave"
          onClick={() => navigate(ROUTES.leaves)}
        />
        <KpiCard
          label="Utilisation"
          value={fmtPct(k.utilisation)}
          description={`Attendance ${fmtPct(k.attendanceRate)} · rostered brand days ÷ available`}
          icon={Gauge}
          tone="violet"
          progress={k.utilisation ?? 0}
          actionLabel="Open roster"
          onClick={() => navigate(ROUTES.roster)}
        />
      </div>

      <div className="grid gap-4 xl:grid-cols-5">
        <div className="xl:col-span-3">
          <AttendanceTrend data={workforce.series} weekly={workforce.weekly} rate={k.attendanceRate} />
        </div>
        <div className="xl:col-span-2">
          <MonthlyTrend data={monthly} />
        </div>
      </div>

      <CoveragePanel data={coverage} />

      <div className="grid gap-4 lg:grid-cols-2">
        <DistributionPanel data={dist} headcount={headcount} />
        <LeavePanel data={leave} />
      </div>

      <p className="flex items-center gap-1.5 text-xs text-muted">
        <Activity className="size-3.5" aria-hidden="true" />
        Present, absent and leave days come from saved rosters and approved leave; future days count as scheduled. Coverage target and shift timings follow
        Settings.
      </p>
    </div>
  )
}
