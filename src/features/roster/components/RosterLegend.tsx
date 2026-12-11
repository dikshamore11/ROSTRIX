import { Plus } from 'lucide-react'
import type { ReactNode } from 'react'
import { cn } from '@/utils/cn'

const ITEMS: Array<{ label: string; swatch: ReactNode }> = [
  {
    label: 'Assigned (brand · process)',
    swatch: <span className="h-4 w-5 rounded bg-indigo-500/10 shadow-[inset_0_2px_0_#6366f1]" />,
  },
  {
    label: 'Unassigned',
    swatch: (
      <span className="grid h-4 w-5 place-items-center rounded border border-dashed border-slate-300 text-slate-300">
        <Plus className="size-2.5" />
      </span>
    ),
  },
  { label: 'Weekly off', swatch: <span className="h-4 w-5 rounded bg-slate-100 dark:bg-slate-800" /> },
  { label: 'Rostered off', swatch: <span className="h-4 w-5 rounded bg-indigo-50 ring-1 ring-indigo-200 ring-inset" /> },
  { label: 'Approved leave', swatch: <span className="h-4 w-5 rounded bg-amber-100" /> },
  { label: 'Public holiday', swatch: <span className="h-4 w-5 rounded bg-rose-100" /> },
  { label: 'Rostered holiday', swatch: <span className="h-4 w-5 rounded bg-sky-50 ring-1 ring-sky-200 ring-inset" /> },
  { label: 'Conflict', swatch: <span className="h-4 w-5 rounded bg-danger/10 ring-2 ring-danger ring-inset" /> },
]

/** Colour key for the roster grid. */
export function RosterLegend({ className }: { className?: string }) {
  return (
    <div className={cn('flex flex-wrap items-center gap-x-4 gap-y-2 text-[11px] text-muted', className)}>
      {ITEMS.map((i) => (
        <span key={i.label} className="inline-flex items-center gap-1.5">
          {i.swatch}
          {i.label}
        </span>
      ))}
      <span className="inline-flex items-center gap-1.5">
        <span className="relative h-4 w-5 rounded bg-indigo-500/10">
          <span className="absolute top-0.5 right-0.5 size-1.5 rounded-full bg-rose-500" />
        </span>
        Holiday duty
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span className="h-4 w-5 rounded bg-slate-50 ring-1 ring-border ring-inset" />
        Sunday column
      </span>
    </div>
  )
}
