import { useState } from 'react'
import type { Process } from '@/types/domain'
import { DeleteProcessDialog } from '../components/DeleteProcessDialog'
import { ProcessFormDrawer, type ProcessFormState } from '../form/ProcessFormDrawer'

interface Options {
  onSaved?: (process: Process, mode: 'create' | 'edit') => void
  onDeleted?: (process: Process) => void
}

/** Owns the create/edit drawer + delete dialog; render `dialogs` once per page. */
export function useProcessDialogs({ onSaved, onDeleted }: Options = {}) {
  const [formState, setFormState] = useState<ProcessFormState>(null)
  const [deleting, setDeleting] = useState<Process | null>(null)

  return {
    openCreate: () => setFormState({ mode: 'create' }),
    openEdit: (process: Process) => setFormState({ mode: 'edit', process }),
    openDelete: (process: Process) => setDeleting(process),
    dialogs: (
      <>
        <ProcessFormDrawer state={formState} onClose={() => setFormState(null)} onSaved={onSaved} />
        <DeleteProcessDialog process={deleting} onClose={() => setDeleting(null)} onDeleted={onDeleted} />
      </>
    ),
  }
}
