import { Copy } from 'lucide-react'
import { useState } from 'react'
import { Modal } from '@/components/ui/Modal'
import type { RosterMonth } from '@/types/domain'
import { cn } from '@/utils/cn'
import { formatMonthKey } from '@/utils/date'

interface Props {
  open: boolean
  month: string
  sourceMonth: string
  source?: RosterMonth
  currentCount: number
  onCopy: (mode: 'replace' | 'fill') => void
  onClose: () => void
}

/** Copies the previous month's saved roster into this month's draft (same-weekday mapping). */
export function CopyMonthDialog({ open, month, sourceMonth, source, currentCount, onCopy, onClose }: Props) {
  const [mode, setMode] = useState<'replace' | 'fill'>('fill')
  const shifts = source?.entries.filter((e) => e.kind === 'shift').length ?? 0

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Copy ${formatMonthKey(sourceMonth)} roster`}
      description={`Into ${formatMonthKey(month)} — added to your draft so you can review before saving.`}
      icon={
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-violet-50 text-violet-600">
          <Copy className="size-5" />
        </span>
      }
      footer={
        <>
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={!source || source.entries.length === 0}
            onClick={() => {
              onCopy(mode)
              onClose()
            }}
          >
            <Copy className="size-4" />
            Copy roster
          </button>
        </>
      }
    >
      {!source || source.entries.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border p-4 text-sm text-muted">
          No roster has been saved for {formatMonthKey(sourceMonth)}. Save that month first, or plan this month manually.
        </p>
      ) : (
        <div className="space-y-4 text-sm">
          <p className="text-muted">
            {formatMonthKey(sourceMonth)} has <span className="font-semibold text-foreground">{shifts}</span> shifts and{' '}
            <span className="font-semibold text-foreground">{source.entries.length - shifts}</span> rostered offs. Each day copies the same weekday from four
            (or five) weeks earlier. Days that would clash with approved leave, weekly offs, public holidays or brand calendars are skipped.
          </p>
          <div role="radiogroup" aria-label="Copy mode" className="space-y-2">
            {(
              [
                { id: 'fill', title: 'Fill empty days only', text: `Keeps the ${currentCount} entries already planned this month.` },
                { id: 'replace', title: 'Replace this month', text: 'Discards current entries for this month and uses the copy.' },
              ] as const
            ).map((o) => (
              <button
                key={o.id}
                type="button"
                role="radio"
                aria-checked={mode === o.id}
                onClick={() => setMode(o.id)}
                className={cn(
                  'w-full rounded-xl border p-3 text-left transition-colors',
                  mode === o.id ? 'border-brand-400 bg-brand-50 ring-2 ring-brand-500/15' : 'border-border hover:bg-surface-muted',
                )}
              >
                <p className="font-medium">{o.title}</p>
                <p className="text-xs text-muted">{o.text}</p>
              </button>
            ))}
          </div>
        </div>
      )}
    </Modal>
  )
}
