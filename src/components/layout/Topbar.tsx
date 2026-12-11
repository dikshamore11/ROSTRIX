import { Menu } from 'lucide-react'
import { NotificationsMenu } from './NotificationsMenu'
import { GlobalSearch } from './search/GlobalSearch'
import { UserMenu } from './UserMenu'

interface TopbarProps {
  onMenuClick: () => void
}

export function Topbar({ onMenuClick }: TopbarProps) {
  return (
    <header className="sticky top-0 z-20 flex print:hidden h-topbar items-center gap-2 border-b border-border bg-surface/85 px-4 backdrop-blur-md sm:gap-3 sm:px-6 lg:px-8">
      <button
        type="button"
        className="btn btn-ghost size-10 shrink-0 rounded-xl px-0 lg:hidden"
        onClick={onMenuClick}
        aria-label="Open navigation"
      >
        <Menu className="size-5" />
      </button>

      <div className="min-w-0 flex-1">
        <GlobalSearch />
      </div>

      <div className="flex shrink-0 items-center gap-1 sm:gap-2">
        <NotificationsMenu />
        <div className="hidden h-6 w-px bg-border sm:block" aria-hidden="true" />
        <UserMenu />
      </div>
    </header>
  )
}
