import { useEffect, useState } from 'react'
import { Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useLocalStorage } from '@/hooks/useLocalStorage'
import { settingsService } from '@/services/settingsService'
import { cn } from '@/utils/cn'
import { Breadcrumbs } from './Breadcrumbs'
import { Sidebar } from './Sidebar'
import { StorageMonitor } from './StorageMonitor'
import { Topbar } from './Topbar'

export function AppLayout() {
  const { pathname } = useLocation()
  const [mobileOpen, setMobileOpen] = useState(false)
  const [collapsed, setCollapsed] = useLocalStorage('rostrix:sidebar-collapsed', false)

  const navigate = useNavigate()

  // Open the preferred landing page once per browser session (only from the root URL).
  useEffect(() => {
    const landing = settingsService.get().profile.landingPage
    let first = false
    try {
      first = !sessionStorage.getItem('rostrix-landed')
      sessionStorage.setItem('rostrix-landed', '1')
    } catch {
      /* storage unavailable — skip redirect */
    }
    if (first && landing !== '/' && window.location.pathname === '/' && !window.location.search) navigate(landing, { replace: true })
    // Runs once on start-up only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Scroll to top on route change.
  useEffect(() => {
    window.scrollTo({ top: 0 })
  }, [pathname])

  return (
    <div className="min-h-svh">
      <Sidebar
        mobileOpen={mobileOpen}
        onMobileClose={() => setMobileOpen(false)}
        collapsed={collapsed}
        onToggleCollapsed={() => setCollapsed((c) => !c)}
      />
      <div
        className={cn(
          'flex min-h-svh flex-col transition-[padding] duration-300 ease-out print:pl-0!',
          collapsed ? 'lg:pl-sidebar-collapsed' : 'lg:pl-sidebar',
        )}
      >
        <Topbar onMenuClick={() => setMobileOpen(true)} />
        <main className="flex-1">
          <div className="mx-auto w-full max-w-[1440px] px-4 pt-5 sm:px-6 lg:px-8 print:hidden">
            <Breadcrumbs />
          </div>
          <StorageMonitor />
          <Outlet />
        </main>
      </div>
    </div>
  )
}
