import {
  Boxes,
  Building,
  CalendarDays,
  CalendarOff,
  ChartColumn,
  FileText,
  LayoutDashboard,
  Settings,
  Users,
  Workflow,
  type LucideIcon,
} from 'lucide-react'
import type { ReactNode } from 'react'
import type { Params } from 'react-router-dom'

/** Single source of truth for app paths. Use these instead of string literals. */
export const ROUTES = {
  dashboard: '/',
  employees: '/employees',
  pods: '/pods',
  brands: '/brands',
  processes: '/processes',
  roster: '/roster',
  rosterGenerator: '/roster/generate',
  leaves: '/leaves',
  analytics: '/analytics',
  reports: '/reports',
  settings: '/settings',
} as const

export type AppRoute = (typeof ROUTES)[keyof typeof ROUTES]

/** Roster generator for a month (yyyy-mm). */
export const rosterGeneratorPath = (month?: string) => (month ? `${ROUTES.rosterGenerator}?month=${month}` : ROUTES.rosterGenerator)

export interface NavItem {
  path: AppRoute
  label: string
  description: string
  icon: LucideIcon
}

export interface NavSection {
  id: string
  /** Section heading; omitted for top-level items (Overview, Settings). */
  label?: string
  items: NavItem[]
}

export const NAV_SECTIONS: readonly NavSection[] = [
  {
    id: 'main',
    items: [
      {
        path: ROUTES.dashboard,
        label: 'Overview',
        description: 'Workforce overview, coverage and key metrics.',
        icon: LayoutDashboard,
      },
    ],
  },
  {
    id: 'workforce',
    label: 'Workforce',
    items: [
      {
        path: ROUTES.employees,
        label: 'Employees',
        description: 'Manage employee profiles, skills and availability.',
        icon: Users,
      },
      { path: ROUTES.pods, label: 'Pods', description: 'Team pods and their member assignments.', icon: Boxes },
    ],
  },
  {
    id: 'operations',
    label: 'Operations',
    items: [
      { path: ROUTES.brands, label: 'Brands', description: 'Client brands and their staffing requirements.', icon: Building },
      { path: ROUTES.processes, label: 'Processes', description: 'Operational processes mapped to brands.', icon: Workflow },
    ],
  },
  {
    id: 'scheduling',
    label: 'Scheduling',
    items: [
      { path: ROUTES.roster, label: 'Monthly Roster', description: 'Plan, generate and publish monthly shift rosters.', icon: CalendarDays },
      { path: ROUTES.leaves, label: 'Leave Management', description: 'Leave requests, approvals and balances.', icon: CalendarOff },
    ],
  },
  {
    id: 'insights',
    label: 'Insights',
    items: [
      { path: ROUTES.analytics, label: 'Analytics', description: 'Workforce trends, utilisation and coverage analytics.', icon: ChartColumn },
      { path: ROUTES.reports, label: 'Reports', description: 'Scheduled and on-demand operational reports.', icon: FileText },
    ],
  },
  {
    id: 'system',
    items: [{ path: ROUTES.settings, label: 'Settings', description: 'Organisation preferences and configuration.', icon: Settings }],
  },
]

export const NAV_ITEMS: readonly NavItem[] = NAV_SECTIONS.flatMap((section) => section.items)

/** Resolves the nav item (and its section) for a pathname, for breadcrumbs and titles. */
export function findNavMatch(pathname: string): { section: NavSection; item: NavItem } | undefined {
  for (const section of NAV_SECTIONS) {
    const item = section.items.find((i) =>
      i.path === ROUTES.dashboard ? pathname === '/' : pathname === i.path || pathname.startsWith(`${i.path}/`),
    )
    if (item) return { section, item }
  }
  return undefined
}

/** Optional `handle` on routes: contributes a trailing breadcrumb (e.g. an employee name). */
export interface RouteHandle {
  crumb?: (params: Params) => ReactNode
}
