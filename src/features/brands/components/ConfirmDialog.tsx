import { LoaderCircle, TriangleExclamationPoint } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Modal } from '@/components/ui/Modal'

export interface ConfirmRequest {
  title: string
  description?: string
  body?: ReactNode
  confirmLabel: string
  /** `primary` for constructive confirmations (e.g. publish); defaults to `danger`. */
  tone?: 'danger' | 'primary'
  /** Replaces the warning icon. */
  icon?: ReactNode
  /** Rejecting with an Error shows its message inside the dialog. */
  onConfirm: () => Promise<void>
}

/** Destructive confirmation with async handling and inline errors. */
export function ConfirmDialog({ request, onClose }: { request: ConfirmRequest | null; onClose: () => void }) {
  if (!request) return null
  return <Content key={request.title} request={request} onClose={onClose} />
}

function Content({ request, onClose }: { request: ConfirmRequest; onClose: () => void }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const confirm = async () => {
    setBusy(true)
    try {
      await request.onConfirm()
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={request.title}
      description={request.description}
      icon={
        request.icon ?? (
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-danger/10 text-danger">
            <TriangleExclamationPoint className="size-5" />
          </span>
        )
      }
      footer={
        <>
          {error && (
            <p className="mr-auto self-center text-xs font-medium text-danger" role="alert">
              {error}
            </p>
          )}
          <button type="button" className="btn btn-secondary" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button type="button" className={request.tone === 'primary' ? 'btn btn-primary' : 'btn btn-danger'} onClick={() => void confirm()} disabled={busy}>
            {busy && <LoaderCircle className="size-4 animate-spin" />}
            {request.confirmLabel}
          </button>
        </>
      }
    >
      {request.body ?? <p className="text-sm text-muted">This action can’t be undone.</p>}
    </Modal>
  )
}
