import { CalendarClock, ChevronsLeft, Sparkles, X } from 'lucide-react'
import { NavLink } from 'react-router-dom'
import { NAV_SECTIONS, ROUTES } from '@/lib/navigation'
import { cn } from '@/utils/cn'

interface SidebarProps {
  /** Mobile drawer visibility. */
  mobileOpen: boolean
  onMobileClose: () => void
  /** Desktop icon-only mode. */
  collapsed: boolean
  onToggleCollapsed: () => void
}

export function Sidebar({ mobileOpen, onMobileClose, collapsed, onToggleCollapsed }: SidebarProps) {
  return (
    <>
      {/* Mobile backdrop */}
      <div
        aria-hidden="true"
        onClick={onMobileClose}
        className={cn(
          'fixed inset-0 z-30 bg-slate-900/40 backdrop-blur-[2px] transition-opacity lg:hidden',
          mobileOpen ? 'opacity-100' : 'pointer-events-none opacity-0',
        )}
      />

      <aside
        aria-label="Sidebar"
        className={cn(
          'fixed inset-y-0 left-0 z-40 flex w-sidebar print:hidden flex-col border-r border-border bg-surface transition-[translate,width] duration-300 ease-out lg:translate-x-0',
          mobileOpen ? 'translate-x-0 shadow-popover' : '-translate-x-full',
          collapsed && 'lg:w-sidebar-collapsed',
        )}
      >
        {/* Brand */}
        <div className="flex h-topbar shrink-0 items-center gap-3 px-5">
          <NavLink to={ROUTES.dashboard} onClick={onMobileClose} className="flex min-w-0 items-center gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-linear-to-br from-brand-500 to-violet-600 text-white shadow-md shadow-brand-500/30">
              <CalendarClock className="size-5" aria-hidden="true" />
            </span>
            <span className={cn('min-w-0 leading-tight', collapsed && 'lg:hidden')}>
              <span className="block text-[15px] font-bold tracking-[0.14em] text-foreground">ROSTRIX</span>
              <span className="block truncate text-[11px] font-medium text-muted">Workforce Intelligence</span>
            </span>
          </NavLink>
          <button
            type="button"
            className="btn btn-ghost ml-auto size-8 px-0 lg:hidden"
            onClick={onMobileClose}
            aria-label="Close navigation"
          >
            <X className="size-5" />
          </button>
        </div>

        {/* Navigation */}
        <nav className="flex-1 overflow-x-hidden overflow-y-auto px-3 py-3" aria-label="Main navigation">
          {NAV_SECTIONS.map((section) => (
            <div key={section.id} className="mb-4 last:mb-0">
              {section.label && (
                <p
                  className={cn(
                    'mb-1.5 px-3 text-[11px] font-semibold tracking-wider text-muted/80 uppercase',
                    collapsed && 'lg:sr-only',
                  )}
                >
                  {section.label}
                </p>
              )}
              {!section.label && section.id === 'system' && <div className="mx-3 mb-3 border-t border-border" />}
              <ul className="space-y-0.5">
                {section.items.map(({ path, label, icon: Icon }) => (
                  <li key={path}>
                    <NavLink
                      to={path}
                      end={path === ROUTES.dashboard}
                      onClick={onMobileClose}
                      title={collapsed ? label : undefined}
                      className={({ isActive }) =>
                        cn('nav-link group relative', isActive && 'nav-link-active', collapsed && 'lg:justify-center lg:px-0')
                      }
                    >
                      {({ isActive }) => (
                        <>
                          {isActive && (
                            <span className="absolute top-1.5 bottom-1.5 left-0 w-[3px] rounded-r-full bg-brand-600" aria-hidden="true" />
                          )}
                          <Icon className="size-[18px] shrink-0" aria-hidden="true" />
                          <span className={cn('truncate', collapsed && 'lg:sr-only')}>{label}</span>
                        </>
                      )}
                    </NavLink>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>

        {/* Footer */}
        <div className="shrink-0 border-t border-border p-3">
          <NavLink
            to={ROUTES.rosterGenerator}
            onClick={onMobileClose}
            className={cn(
              'mb-3 block rounded-xl bg-linear-to-br from-brand-50 to-violet-50 p-3.5 ring-1 ring-brand-100 transition-shadow hover:ring-brand-300',
              collapsed && 'lg:hidden',
            )}
          >
            <div className="flex items-center gap-2 text-xs font-semibold text-brand-700">
              <Sparkles className="size-3.5" aria-hidden="true" />
              Roster Generator
            </div>
            <p className="mt-1 text-[11px] leading-relaxed text-muted">Build an optimised monthly roster from availability and staffing rules.</p>
          </NavLink>
          <button
            type="button"
            onClick={onToggleCollapsed}
            className={cn('nav-link hidden w-full lg:flex', collapsed && 'justify-center px-0')}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            <ChevronsLeft className={cn('size-[18px] shrink-0 transition-transform', collapsed && 'rotate-180')} />
            <span className={cn(collapsed && 'sr-only')}>Collapse</span>
          </button>
        </div>
      </aside>
    </>
  )
}
