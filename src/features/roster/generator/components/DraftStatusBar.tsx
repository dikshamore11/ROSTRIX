import { ArrowRight, CircleCheck, FilePenLine, Save, Send, Trash2, TriangleExclamationPoint } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Badge } from '@/components/ui/Badge'
import { ROUTES } from '@/lib/navigation'
import type { RosterDraft } from '@/services/rosterDraftService'
import { formatRelativeTime } from '@/utils/date'

interface Props {
  draft: RosterDraft
  /** Current published revision of the month (null = never published). */
  publishedRevision: number | null
  changeCount: number
  scopeLabel: string
  onSave: () => void
  onPublish: () => void
  onDiscard: () => void
}

/** Draft lifecycle: status, staleness warning and save / publish / discard actions. */
export function DraftStatusBar({ draft, publishedRevision, changeCount, scopeLabel, onSave, onPublish, onDiscard }: Props) {
  const published = draft.status === 'published' && changeCount === 0
  const stale = !published && draft.basedOnRevision !== publishedRevision

  return (
    <section className="card p-4" aria-label="Draft status">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          <span
            className={
              published
                ? 'grid size-10 shrink-0 place-items-center rounded-xl bg-success/10 text-success'
                : 'grid size-10 shrink-0 place-items-center rounded-xl bg-warning/10 text-amber-600'
            }
          >
            {published ? <CircleCheck className="size-5" /> : <FilePenLine className="size-5" />}
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <p className="font-semibold">{published ? `Published as revision ${draft.publishedRevision}` : 'Draft roster — not published'}</p>
              {changeCount > 0 ? (
                <Badge tone="warning" dot>
                  {changeCount} unsaved edit{changeCount === 1 ? '' : 's'}
                </Badge>
              ) : draft.editCount > 0 ? (
                <Badge tone="info">
                  {draft.editCount} manual edit{draft.editCount === 1 ? '' : 's'}
                </Badge>
              ) : null}
            </div>
            <p className="text-xs text-muted">
              Generated {formatRelativeTime(draft.generatedAt)}
              {draft.updatedAt !== draft.generatedAt && ` · updated ${formatRelativeTime(draft.updatedAt)}`} · {scopeLabel}
              {published && draft.publishedAt && ` · published ${formatRelativeTime(draft.publishedAt)}`}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
          <button type="button" className="btn btn-ghost min-h-11 text-danger hover:bg-danger/10 sm:min-h-10" onClick={onDiscard}>
            <Trash2 className="size-4" />
            Discard draft
          </button>
          <button type="button" className="btn btn-secondary min-h-11 sm:min-h-10" onClick={onSave} disabled={changeCount === 0}>
            <Save className="size-4" />
            Save draft
          </button>
          {published ? (
            <Link to={ROUTES.roster + `?month=${draft.month}`} className="btn btn-primary col-span-2 min-h-11 sm:min-h-10">
              Open in Monthly Roster
              <ArrowRight className="size-4" />
            </Link>
          ) : (
            <button
              type="button"
              className="btn btn-primary col-span-2 min-h-11 bg-linear-to-r from-brand-600 to-violet-600 shadow-md shadow-brand-600/25 hover:from-brand-700 hover:to-violet-700 sm:min-h-10"
              onClick={onPublish}
            >
              <Send className="size-4" />
              Publish roster
            </button>
          )}
        </div>
      </div>

      {stale && (
        <p className="mt-3 flex gap-2 rounded-xl bg-warning/10 p-3 text-xs text-amber-800">
          <TriangleExclamationPoint className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          The published roster changed since this draft was generated (revision {draft.basedOnRevision ?? 'none'} → {publishedRevision ?? 'none'}). Publishing
          replaces it; regenerate first to build on the latest version.
        </p>
      )}
    </section>
  )
}
