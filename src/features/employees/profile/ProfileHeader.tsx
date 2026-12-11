import { CalendarDays, Hash, Mail, MapPin, PencilLine, Phone, Trash2 } from 'lucide-react'
import { Avatar } from '@/components/ui/Avatar'
import { findPod } from '@/services/catalogService'
import type { Employee } from '@/types/domain'
import { parseIsoDate } from '@/utils/date'
import { EmployeeStatusBadge } from '../components/EmployeeStatusBadge'
import { formatTenure } from './profileUtils'

interface Props {
  employee: Employee
  onEdit: () => void
  onDelete: () => void
}

export function ProfileHeader({ employee, onEdit, onDelete }: Props) {
  const pod = findPod(employee.podId)
  const joined = parseIsoDate(employee.joiningDate)

  return (
    <section className="card overflow-hidden">
      <div
        className="h-24 bg-linear-to-r from-brand-500/90 via-violet-500/80 to-sky-400/70 sm:h-28"
        style={pod ? { backgroundImage: `linear-gradient(110deg, ${pod.color}e6, #8b5cf6cc 55%, #38bdf8b3)` } : undefined}
        aria-hidden="true"
      />
      <div className="px-5 pb-5 sm:px-6">
        <div className="-mt-10 flex flex-col gap-4 sm:-mt-12 sm:flex-row sm:items-start">
          <Avatar name={employee.name} size="xl" className="ring-4 ring-surface" />
          <div className="min-w-0 flex-1 sm:pt-14">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="truncate text-xl font-semibold sm:text-2xl">{employee.name}</h1>
              <EmployeeStatusBadge status={employee.status} />
            </div>
            <p className="mt-0.5 text-sm text-muted">
              {employee.designation}
              {pod && (
                <>
                  {' · '}
                  <span className="inline-flex items-center gap-1.5">
                    <span className="size-2 rounded-full" style={{ backgroundColor: pod.color }} aria-hidden="true" />
                    Pod {pod.name}
                  </span>
                </>
              )}
            </p>
          </div>
          <div className="flex gap-2 sm:pt-14">
            <button type="button" className="btn btn-secondary h-10 rounded-xl" onClick={onEdit}>
              <PencilLine className="size-4" />
              Edit profile
            </button>
            <button type="button" className="btn h-10 rounded-xl border border-danger/30 bg-surface text-danger hover:bg-danger/10" onClick={onDelete}>
              <Trash2 className="size-4" />
              <span className="sr-only sm:not-sr-only">Delete</span>
            </button>
          </div>
        </div>

        <div className="mt-5 flex flex-wrap gap-x-6 gap-y-2 border-t border-border pt-4 text-sm text-muted">
          <span className="flex items-center gap-1.5">
            <Hash className="size-4" aria-hidden="true" />
            <span className="font-mono text-xs font-medium text-foreground">{employee.id}</span>
          </span>
          <a href={`mailto:${employee.email}`} className="flex min-w-0 items-center gap-1.5 hover:text-brand-600">
            <Mail className="size-4 shrink-0" aria-hidden="true" />
            <span className="truncate">{employee.email}</span>
          </a>
          <a href={`tel:${employee.phone.replace(/\s/g, '')}`} className="flex items-center gap-1.5 hover:text-brand-600">
            <Phone className="size-4" aria-hidden="true" />
            {employee.phone}
          </a>
          {employee.location && (
            <span className="flex items-center gap-1.5">
              <MapPin className="size-4" aria-hidden="true" />
              {employee.location}
            </span>
          )}
          <span className="flex items-center gap-1.5">
            <CalendarDays className="size-4" aria-hidden="true" />
            Joined {joined.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })} · {formatTenure(employee.joiningDate)}
          </span>
        </div>
      </div>
    </section>
  )
}
