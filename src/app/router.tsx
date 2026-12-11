import type { ComponentType } from 'react'
import { createBrowserRouter } from 'react-router-dom'
import { AppLayout } from '@/components/layout/AppLayout'
import { NotFoundPage } from '@/components/shared/NotFoundPage'
import { PageLoader } from '@/components/shared/PageLoader'
import { BrandCrumb } from '@/features/brands/components/BrandCrumb'
import { EmployeeCrumb } from '@/features/employees/components/EmployeeCrumb'
import { PodCrumb } from '@/features/pods/components/PodCrumb'
import { ProcessCrumb } from '@/features/processes/components/ProcessCrumb'
import { ROUTES, type RouteHandle } from '@/lib/navigation'

/** Code-splits each feature page into its own chunk (loaded on first visit). */
const page = (load: () => Promise<{ default: ComponentType }>) => async () => ({ Component: (await load()).default })

export const router = createBrowserRouter([
  {
    path: ROUTES.dashboard,
    element: <AppLayout />,
    hydrateFallbackElement: <PageLoader fullScreen />,
    children: [
      { index: true, lazy: page(() => import('@/features/dashboard/DashboardPage')) },
      { path: ROUTES.employees, lazy: page(() => import('@/features/employees/EmployeesPage')) },
      {
        path: `${ROUTES.employees}/:employeeId`,
        lazy: page(() => import('@/features/employees/EmployeeProfilePage')),
        handle: { crumb: (params) => <EmployeeCrumb id={params.employeeId} /> } satisfies RouteHandle,
      },
      { path: ROUTES.pods, lazy: page(() => import('@/features/pods/PodsPage')) },
      {
        path: `${ROUTES.pods}/:podId`,
        lazy: page(() => import('@/features/pods/PodProfilePage')),
        handle: { crumb: (params) => <PodCrumb id={params.podId} /> } satisfies RouteHandle,
      },
      { path: ROUTES.brands, lazy: page(() => import('@/features/brands/BrandsPage')) },
      {
        path: `${ROUTES.brands}/:brandId`,
        lazy: page(() => import('@/features/brands/BrandProfilePage')),
        handle: { crumb: (params) => <BrandCrumb id={params.brandId} /> } satisfies RouteHandle,
      },
      { path: ROUTES.processes, lazy: page(() => import('@/features/processes/ProcessesPage')) },
      {
        path: `${ROUTES.processes}/:processId`,
        lazy: page(() => import('@/features/processes/ProcessProfilePage')),
        handle: { crumb: (params) => <ProcessCrumb id={params.processId} /> } satisfies RouteHandle,
      },
      { path: ROUTES.roster, lazy: page(() => import('@/features/roster/RosterPage')) },
      {
        path: ROUTES.rosterGenerator,
        lazy: page(() => import('@/features/roster/generator/RosterGeneratorPage')),
        handle: { crumb: () => 'Roster Generator' } satisfies RouteHandle,
      },
      { path: ROUTES.leaves, lazy: page(() => import('@/features/leaves/LeavesPage')) },
      { path: ROUTES.analytics, lazy: page(() => import('@/features/analytics/AnalyticsPage')) },
      { path: ROUTES.reports, lazy: page(() => import('@/features/reports/ReportsPage')) },
      { path: ROUTES.settings, lazy: page(() => import('@/features/settings/SettingsPage')) },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
])
