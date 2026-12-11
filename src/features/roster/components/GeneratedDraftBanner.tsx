import { ArrowRight, FilePenLine } from 'lucide-react'
import { Link } from 'react-router-dom'
import { rosterGeneratorPath } from '@/lib/navigation'
import type { RosterDraft } from '@/services/rosterDraftService'
import { formatRelativeTime } from '@/utils/date'

/** Shown on the Monthly Roster when a generated draft for the month is waiting to be reviewed and published. */
export function GeneratedDraftBanner({ draft }: { draft?: RosterDraft }) {
  if (!draft || draft.status !== 'draft') return null
  const coverage = draft.stats.required ? Math.round((draft.stats.filled / draft.stats.required) * 1000) / 10 : 100
  return (
    <div
      className="flex flex-col gap-3 rounded-2xl border border-brand-200 bg-linear-to-r from-brand-50 to-violet-50 p-4 sm:flex-row sm:items-center sm:justify-between"
      role="status"
    >
      <div className="flex items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-white text-brand-600 shadow-sm">
          <FilePenLine className="size-5" aria-hidden="true" />
        </span>
        <div>
          <p className="text-sm font-semibold text-brand-900">A generated roster draft is waiting for review</p>
          <p className="text-xs text-brand-800/80">
            Generated {formatRelativeTime(draft.generatedAt)} · {draft.stats.generated} assignments · {coverage}% coverage at generation. This page shows the
            published roster until the draft is published.
          </p>
        </div>
      </div>
      <Link to={rosterGeneratorPath(draft.month)} className="btn btn-primary min-h-11 shrink-0 sm:min-h-10">
        Review draft
        <ArrowRight className="size-4" />
      </Link>
    </div>
  )
}
