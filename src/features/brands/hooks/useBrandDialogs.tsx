import { useState } from 'react'
import type { Brand } from '@/types/domain'
import { DeleteBrandDialog } from '../components/DeleteBrandDialog'
import { BrandFormDrawer, type BrandFormState } from '../form/BrandFormDrawer'

interface Options {
  onSaved?: (brand: Brand, mode: 'create' | 'edit') => void
  onDeleted?: (brand: Brand) => void
}

/** Owns the add/edit drawer + delete dialog; render `dialogs` once per page. */
export function useBrandDialogs({ onSaved, onDeleted }: Options = {}) {
  const [formState, setFormState] = useState<BrandFormState>(null)
  const [deleting, setDeleting] = useState<Brand | null>(null)

  return {
    openCreate: () => setFormState({ mode: 'create' }),
    openEdit: (brand: Brand) => setFormState({ mode: 'edit', brand }),
    openDelete: (brand: Brand) => setDeleting(brand),
    dialogs: (
      <>
        <BrandFormDrawer state={formState} onClose={() => setFormState(null)} onSaved={onSaved} />
        <DeleteBrandDialog brand={deleting} onClose={() => setDeleting(null)} onDeleted={onDeleted} />
      </>
    ),
  }
}
