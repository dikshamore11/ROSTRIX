import { useState } from 'react'
import type { Employee } from '@/types/domain'
import { DeleteEmployeeDialog } from '../components/DeleteEmployeeDialog'
import { EmployeeFormDrawer } from '../form/EmployeeFormDrawer'

interface Options {
  onSaved?: (employee: Employee, mode: 'create' | 'edit') => void
  onDeleted?: (employee: Employee) => void
}

/** Owns add/edit drawer + delete dialog state; render `dialogs` once per page. */
export function useEmployeeDialogs({ onSaved, onDeleted }: Options = {}) {
  const [formState, setFormState] = useState<{ mode: 'create' } | { mode: 'edit'; employee: Employee } | null>(null)
  const [deleting, setDeleting] = useState<Employee | null>(null)

  return {
    openCreate: () => setFormState({ mode: 'create' }),
    openEdit: (employee: Employee) => setFormState({ mode: 'edit', employee }),
    openDelete: (employee: Employee) => setDeleting(employee),
    dialogs: (
      <>
        <EmployeeFormDrawer state={formState} onClose={() => setFormState(null)} onSaved={onSaved} />
        <DeleteEmployeeDialog employee={deleting} onClose={() => setDeleting(null)} onDeleted={onDeleted} />
      </>
    ),
  }
}
