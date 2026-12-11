import { RefreshCw, TriangleExclamationPoint } from 'lucide-react'

/**
 * Shown when the saved version changed (usually in another browser tab)
 * while this tab still holds unsaved edits.
 */
export function StaleEditsBanner({ subject, onReload }: { subject: string; onReload: () => void }) {
  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 sm:flex-row sm:items-center sm:justify-between print:hidden" role="alert">
      <div className="flex items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-white text-amber-600 shadow-sm">
          <TriangleExclamationPoint className="size-5" aria-hidden="true" />
        </span>
        <div>
          <p className="text-sm font-semibold text-amber-900">The {subject} was changed in another tab</p>
          <p className="text-xs text-amber-800/90">
            Your unsaved edits are based on an older version. Load the latest version (your edits are discarded), or save to overwrite it with your
            version — you’ll be asked to confirm.
          </p>
        </div>
      </div>
      <button type="button" className="btn btn-secondary min-h-11 shrink-0 sm:min-h-10" onClick={onReload}>
        <RefreshCw className="size-4" />
        Load latest version
      </button>
    </div>
  )
}
