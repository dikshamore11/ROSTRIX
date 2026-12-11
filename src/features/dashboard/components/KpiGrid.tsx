import { Boxes, Building, CalendarClock, CalendarOff, ShieldCheck, Users } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { ROUTES } from '@/lib/navigation'
import type { DashboardSummary } from '@/services/dashboardService'
import { KpiCard, type KpiCardProps } from './KpiCard'

interface KpiGridProps {
  summary: DashboardSummary
  pendingLeaves: number
}

export function KpiGrid({ summary, pendingLeaves }: KpiGridProps) {
  const navigate = useNavigate()

  const cards: Array<Omit<KpiCardProps, 'onClick'> & { to: string }> = [
    {
      label: 'Total Employees',
      value: String(summary.totalEmployees),
      description: summary.newJoinersThisMonth
        ? `${summary.newJoinersThisMonth} new joiner${summary.newJoinersThisMonth > 1 ? 's' : ''} this month`
        : 'Active workforce',
      icon: Users,
      tone: 'brand',
      trend: summary.newJoinersThisMonth ? { label: `+${summary.newJoinersThisMonth}`, direction: 'up', positive: true } : undefined,
      actionLabel: 'View employees',
      to: ROUTES.employees,
    },
    {
      label: 'Active Brands',
      value: String(summary.activeBrands),
      description: `Across ${summary.processCount} operational processes`,
      icon: Building,
      tone: 'violet',
      trend: { label: '+1', direction: 'up', positive: true },
      actionLabel: 'View brands',
      to: ROUTES.brands,
    },
    {
      label: 'Operational Pods',
      value: String(summary.operationalPods),
      description: `Avg. ${summary.avgPodSize} members per pod`,
      icon: Boxes,
      tone: 'sky',
      actionLabel: 'View pods',
      to: ROUTES.pods,
    },
    {
      label: 'Brand Coverage',
      value: `${summary.coveragePercent}%`,
      description: `14-day forecast · ${summary.brandsOnTarget} of ${summary.activeBrands} brands on target`,
      icon: ShieldCheck,
      tone: 'emerald',
      trend: { label: '+2.1%', direction: 'up', positive: true },
      progress: summary.coveragePercent,
      actionLabel: 'View coverage',
      to: ROUTES.brands,
    },
    {
      label: 'Pending Leave Requests',
      value: String(pendingLeaves),
      description: pendingLeaves > 0 ? 'Awaiting manager approval' : 'All requests reviewed',
      icon: CalendarOff,
      tone: 'amber',
      actionLabel: 'Review leaves',
      to: ROUTES.leaves,
    },
    {
      label: 'Scheduling Conflicts',
      value: String(summary.conflicts),
      description: 'Resolve before publishing',
      icon: CalendarClock,
      tone: 'rose',
      trend: { label: '-2', direction: 'down', positive: true },
      actionLabel: 'Resolve',
      to: ROUTES.roster,
    },
  ]

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {cards.map(({ to, ...card }) => (
        <KpiCard key={card.label} {...card} onClick={() => navigate(to)} />
      ))}
    </div>
  )
}
