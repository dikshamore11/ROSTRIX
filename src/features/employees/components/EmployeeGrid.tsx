import { CalendarOff, Clock, Mail } from 'lucide-react'
import { Avatar } from '@/components/ui/Avatar'
import { formatWeeklyOff, SHIFTS } from '@/lib/workforce'
import { findPod } from '@/services/catalogService'
import type { Employee } from '@/types/domain'
import { cn } from '@/utils/cn'
import { brandNames } from '../directory'
import { EmployeeActions } from './EmployeeActions'
import { EmployeeStatusBadge } from './EmployeeStatusBadge'
import { TagList } from './TagList'

interface Props {
  employees: Employee[]
  onView: (e: Employee) => void
  onEdit: (e: Employee) => void
  onDelete: (e: Employee) => void
}

export function EmployeeGrid({ employees, onView, onEdit, onDelete }: Props) {
  return (
    <div className="grid grid-cols-1 gap-4 p-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
      {employees.map((e) => {
        const pod = findPod(e.podId)
        return (
          <article
            key={e.id}
            onClick={() => onView(e)}
            className={cn('card card-interactive group relative flex cursor-pointer flex-col overflow-hidden', e.status === 'inactive' && 'opacity-75')}
          >
            <div className="h-1.5" style={{ backgroundColor: pod?.color ?? '#e2e8f0' }} aria-hidden="true" />
            <div className="flex flex-1 flex-col p-4">
              <div className="flex items-start gap-3">
                <Avatar name={e.name} size="lg" className={cn(e.status === 'inactive' && 'grayscale')} />
                <div className="min-w-0 flex-1">
                  <h3 className="truncate text-sm font-semibold group-hover:text-brand-700">{e.name}</h3>
                  <p className="truncate text-xs text-muted">{e.designation}</p>
                  <p className="mt-0.5 font-mono text-[11px] text-muted">{e.id}</p>
                </div>
                <EmployeeStatusBadge status={e.status} />
              </div>

              <div className="mt-4 space-y-1.5 text-xs text-muted">
                <p className="flex items-center gap-2 truncate" title={e.email}>
                  <Mail className="size-3.5 shrink-0" aria-hidden="true" />
                  <span className="truncate">{e.email}</span>
                </p>
                <p className="flex items-center gap-2">
                  <Clock className="size-3.5 shrink-0" aria-hidden="true" />
                  {SHIFTS[e.shift].label} shift · {SHIFTS[e.shift].hours}
                </p>
                <p className="flex items-center gap-2">
                  <CalendarOff className="size-3.5 shrink-0" aria-hidden="true" />
                  Off: {formatWeeklyOff(e.weeklyOff)}
                </p>
              </div>

              <div className="mt-3 flex-1">
                <TagList tags={brandNames(e)} max={3} />
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-border pt-3">
                {pod && (
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium">
                    <span className="size-2 rounded-full" style={{ backgroundColor: pod.color }} aria-hidden="true" />
                    Pod {pod.name}
                  </span>
                )}
                <EmployeeActions employee={e} onView={onView} onEdit={onEdit} onDelete={onDelete} />
              </div>
            </div>
          </article>
        )
      })}
    </div>
  )
}
