import { Plane, UserCheck, UserX, Users, type LucideIcon } from 'lucide-react'
import type { Employee, EmploymentStatus } from '@/types/domain'
import { cn } from '@/utils/cn'

interface Props {
  employees: Employee[]
  activeStatus: EmploymentStatus | ''
  onSelect: (status: EmploymentStatus | '') => void
}

export function EmployeeStats({ employees, activeStatus, onSelect }: Props) {
  const count = (s: EmploymentStatus) => employees.filter((e) => e.status === s).length
  const total = employees.length

  const stats: Array<{ key: EmploymentStatus | ''; label: string; value: number; hint: string; icon: LucideIcon; tone: string }> = [
    { key: '', label: 'Total employees', value: total, hint: 'All records in directory', icon: Users, tone: 'bg-indigo-50 text-indigo-600 ring-indigo-100' },
    { key: 'active', label: 'Active', value: count('active'), hint: `${total ? Math.round((count('active') / total) * 100) : 0}% of workforce`, icon: UserCheck, tone: 'bg-emerald-50 text-emerald-600 ring-emerald-100' },
    { key: 'on_leave', label: 'On leave', value: count('on_leave'), hint: 'Extended leave', icon: Plane, tone: 'bg-amber-50 text-amber-600 ring-amber-100' },
    { key: 'inactive', label: 'Inactive', value: count('inactive'), hint: 'Former / deactivated', icon: UserX, tone: 'bg-slate-100 text-slate-500 ring-slate-200' },
  ]

  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
      {stats.map(({ key, label, value, hint, icon: Icon, tone }) => {
        const active = activeStatus === key
        return (
          <button
            key={label}
            type="button"
            aria-pressed={active}
            onClick={() => onSelect(active && key ? '' : key)}
            className={cn(
              'card card-interactive flex items-center gap-3.5 p-4 text-left',
              active && 'border-brand-300 ring-2 ring-brand-500/15',
            )}
          >
            <span className={cn('grid size-11 shrink-0 place-items-center rounded-xl ring-1', tone)}>
              <Icon className="size-5" aria-hidden="true" />
            </span>
            <span className="min-w-0">
              <span className="block text-xs font-medium text-muted">{label}</span>
              <span className="block text-2xl font-semibold tracking-tight tabular-nums">{value}</span>
              <span className="hidden truncate text-[11px] text-muted sm:block">{hint}</span>
            </span>
          </button>
        )
      })}
    </div>
  )
}
