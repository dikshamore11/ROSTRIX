import { RotateCcw, Save, TriangleExclamationPoint } from 'lucide-react'
import { Modal } from '@/components/ui/Modal'

/** Floating bar shown while the roster draft has unsaved changes. */
export function UnsavedBar({ count, onSave, onReset }: { count: number; onSave: () => void; onReset: () => void }) {
  if (count === 0) return null
  return (
    <div className="pointer-events-none sticky bottom-4 z-30 flex justify-center print:hidden">
      <div className="pointer-events-auto flex animate-slide-up items-center gap-3 rounded-2xl border border-border bg-surface/95 py-2 pr-2 pl-4 shadow-popover backdrop-blur">
        <span className="relative flex size-2.5">
          <span className="absolute inline-flex size-full animate-ping rounded-full bg-amber-400 opacity-60" />
          <span className="relative inline-flex size-2.5 rounded-full bg-amber-500" />
        </span>
        <span className="text-sm font-medium">
          {count} unsaved change{count === 1 ? '' : 's'}
        </span>
        <button type="button" className="btn btn-ghost h-8 px-3" onClick={onReset}>
          <RotateCcw className="size-4" />
          Reset
        </button>
        <button type="button" className="btn btn-primary h-8 px-3" onClick={onSave}>
          <Save className="size-4" />
          Save roster
        </button>
      </div>
    </div>
  )
}

interface GuardProps {
  open: boolean
  count: number
  destination: string
  onSave: () => void
  onDiscard: () => void
  onStay: () => void
}

/** Asked before leaving the month / page with unsaved roster changes. */
export function UnsavedChangesDialog({ open, count, destination, onSave, onDiscard, onStay }: GuardProps) {
  return (
    <Modal
      open={open}
      onClose={onStay}
      title="Save roster changes?"
      description={`You have ${count} unsaved change${count === 1 ? '' : 's'} before going to ${destination}.`}
      icon={
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-amber-50 text-amber-600">
          <TriangleExclamationPoint className="size-5" />
        </span>
      }
      footer={
        <>
          <button type="button" className="btn btn-secondary sm:mr-auto" onClick={onStay}>
            Stay here
          </button>
          <button type="button" className="btn btn-secondary text-danger" onClick={onDiscard}>
            Discard changes
          </button>
          <button type="button" className="btn btn-primary" onClick={onSave}>
            <Save className="size-4" />
            Save and continue
          </button>
        </>
      }
    >
      <p className="text-sm text-muted">Unsaved assignments only exist in this page. Save them to update employee profiles, availability and coverage.</p>
    </Modal>
  )
}
