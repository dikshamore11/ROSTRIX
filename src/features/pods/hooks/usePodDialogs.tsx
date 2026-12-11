import { useState } from 'react'
import type { Pod } from '@/types/domain'
import { DeletePodDialog } from '../components/DeletePodDialog'
import { PodFormDrawer, type PodFormState } from '../form/PodFormDrawer'

interface Options {
  onSaved?: (pod: Pod, mode: 'create' | 'edit') => void
  onDeleted?: (pod: Pod) => void
}

/** Owns the create/edit drawer + delete dialog; render `dialogs` once per page. */
export function usePodDialogs({ onSaved, onDeleted }: Options = {}) {
  const [formState, setFormState] = useState<PodFormState>(null)
  const [deleting, setDeleting] = useState<Pod | null>(null)
  return {
    openCreate: () => setFormState({ mode: 'create' }),
    openEdit: (pod: Pod) => setFormState({ mode: 'edit', pod }),
    openDelete: (pod: Pod) => setDeleting(pod),
    dialogs: (
      <>
        <PodFormDrawer state={formState} onClose={() => setFormState(null)} onSaved={onSaved} />
        <DeletePodDialog pod={deleting} onClose={() => setDeleting(null)} onDeleted={onDeleted} />
      </>
    ),
  }
}
