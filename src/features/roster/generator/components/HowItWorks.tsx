import { GitMerge, ListChecks, ShieldCheck, Sparkles } from 'lucide-react'

const STEPS = [
  {
    icon: ShieldCheck,
    title: 'Hard constraints first',
    text: 'Only people mapped to the brand process, available that day (no approved leave, weekly off or inactivity), free of other assignments and overlapping shifts are considered. Slots never get more people than required.',
  },
  {
    icon: ListChecks,
    title: 'Scarcest slots first',
    text: 'Each day, slots with the fewest spare candidates are filled first. Candidates are ranked by workload balance, continuity with the previous day, the published roster, primary skill and brand, and home pod.',
  },
  {
    icon: GitMerge,
    title: 'Augmenting-path repair',
    text: 'For every slot still short, the engine searches for a chain of reassignments that frees a suitable person. When no chain exists the day’s coverage is provably the maximum possible.',
  },
  {
    icon: Sparkles,
    title: 'Review, edit and publish',
    text: 'The result is a draft: inspect coverage and issues, edit any cell, save the draft, then publish it to the Monthly Roster. Published rosters are never touched until you publish.',
  },
]

/** Explains the scheduling engine before the first generation. */
export function HowItWorks() {
  return (
    <section className="card p-5" aria-labelledby="how-it-works-title">
      <h2 id="how-it-works-title" className="font-semibold">
        How the roster generator works
      </h2>
      <p className="mt-1 text-sm text-muted">
        A deterministic, constraint-based scheduler — the same data always produces the same roster. It uses employee mappings, pods, brand and process
        calendars, staffing minimums, weekly offs, public holidays and approved leave. No machine learning is involved.
      </p>
      <ol className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {STEPS.map(({ icon: Icon, title, text }, i) => (
          <li key={title} className="rounded-xl border border-border bg-surface-muted/40 p-4">
            <div className="flex items-center gap-2">
              <span className="grid size-8 place-items-center rounded-lg bg-brand-50 text-brand-600">
                <Icon className="size-4" aria-hidden="true" />
              </span>
              <span className="text-xs font-semibold text-muted">Step {i + 1}</span>
            </div>
            <p className="mt-2 text-sm font-semibold">{title}</p>
            <p className="mt-1 text-xs text-muted">{text}</p>
          </li>
        ))}
      </ol>
    </section>
  )
}
