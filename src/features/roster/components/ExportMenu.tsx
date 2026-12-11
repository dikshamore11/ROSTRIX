import { ChevronDown, Download, FileSpreadsheet, FileText, Gauge, LoaderCircle } from 'lucide-react'
import { useCallback, useRef, useState } from 'react'
import { useDismiss } from '@/hooks/useDismiss'

interface Props {
  onExcel: () => Promise<void>
  onRoster?: () => void
  onCoverage?: () => void
  disabled?: boolean
}

/** Export dropdown: formatted Excel workbook (primary) or plain CSV extracts. */
export function ExportMenu({ onExcel, onRoster, onCoverage, disabled = false }: Props) {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const close = useCallback(() => setOpen(false), [])
  useDismiss(ref, open, close)

  const items = [
    {
      label: 'Excel workbook (.xlsx)',
      hint: 'Colour-coded roster, coverage, daily summary and legend sheets',
      icon: FileSpreadsheet,
      run: async () => {
        setBusy(true)
        try {
          await onExcel()
        } finally {
          setBusy(false)
        }
      },
    },
    onRoster && { label: 'Roster CSV', hint: 'Plain employee × day codes', icon: FileText, run: onRoster },
    onCoverage && { label: 'Coverage CSV', hint: 'Required vs assigned per day', icon: Gauge, run: onCoverage },
  ].filter((item) => !!item)

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        className="btn btn-secondary h-10 rounded-xl shadow-card"
        aria-haspopup="menu"
        aria-expanded={open}
        disabled={busy || disabled}
        onClick={() => setOpen((o) => !o)}
      >
        {busy ? <LoaderCircle className="size-4 animate-spin" /> : <Download className="size-4" />}
        <span className="hidden sm:inline">Export</span>
        <ChevronDown className="size-3.5 text-muted" />
      </button>
      {open && (
        <div role="menu" className="popover absolute right-0 z-40 mt-2 w-80 p-1.5">
          {items.map(({ label, hint, icon: Icon, run }) => (
            <button
              key={label}
              type="button"
              role="menuitem"
              onClick={() => {
                close()
                void run()
              }}
              className="flex w-full items-start gap-3 rounded-lg px-3 py-2 text-left hover:bg-surface-muted"
            >
              <Icon className="mt-0.5 size-4 text-brand-600" />
              <span>
                <span className="block text-sm font-medium">{label}</span>
                <span className="block text-xs text-muted">{hint}</span>
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
