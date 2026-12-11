import { Avatar } from '@/components/ui/Avatar'
import { findPod } from '@/services/catalogService'
import type { Employee } from '@/types/domain'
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

const TH = 'px-3 py-3 font-medium whitespace-nowrap'

export function EmployeeTable({ employees, onView, onEdit, onDelete }: Props) {
  return (
    <div className="relative overflow-x-auto">
      <table className="w-full min-w-[1040px] text-left text-sm">
        <thead>
          <tr className="border-b border-border bg-surface-muted/60 text-xs text-muted">
            <th scope="col" className={`${TH} pl-5`}>Employee</th>
            <th scope="col" className={TH}>Employee ID</th>
            <th scope="col" className={TH}>Email</th>
            <th scope="col" className={TH}>Designation</th>
            <th scope="col" className={TH}>Pod</th>
            <th scope="col" className={TH}>Assigned brands</th>
            <th scope="col" className={TH}>Status</th>
            <th scope="col" className={`${TH} pr-5 text-right`}>Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {employees.map((e) => {
            const pod = findPod(e.podId)
            return (
              <tr
                key={e.id}
                onClick={() => onView(e)}
                className="group cursor-pointer transition-colors hover:bg-brand-50/40"
              >
                <td className="py-3 pr-3 pl-5">
                  <div className="flex items-center gap-3">
                    <Avatar name={e.name} size="md" className={e.status === 'inactive' ? 'opacity-50 grayscale' : undefined} />
                    <div className="min-w-0">
                      <button
                        type="button"
                        onClick={(ev) => {
                          ev.stopPropagation()
                          onView(e)
                        }}
                        className="block truncate text-left font-semibold group-hover:text-brand-700"
                      >
                        {e.name}
                      </button>
                      <p className="truncate text-xs text-muted">{e.location}</p>
                    </div>
                  </div>
                </td>
                <td className="px-3 py-3 font-mono text-xs text-muted">{e.id}</td>
                <td className="max-w-[220px] truncate px-3 py-3 text-muted" title={e.email}>
                  {e.email}
                </td>
                <td className="px-3 py-3 whitespace-nowrap">{e.designation}</td>
                <td className="px-3 py-3">
                  {pod && (
                    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                      <span className="size-2 rounded-full" style={{ backgroundColor: pod.color }} aria-hidden="true" />
                      {pod.name}
                    </span>
                  )}
                </td>
                <td className="px-3 py-3">
                  <TagList tags={brandNames(e)} />
                </td>
                <td className="px-3 py-3">
                  <EmployeeStatusBadge status={e.status} />
                </td>
                <td className="py-3 pr-5 pl-3">
                  <EmployeeActions employee={e} onView={onView} onEdit={onEdit} onDelete={onDelete} className="justify-end" />
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
