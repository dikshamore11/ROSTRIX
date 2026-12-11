import { FileSpreadsheet, Printer, Sparkles } from 'lucide-react'

/** Icon, label and colour per history action. */
export const ACTION_META = {
  generated: { label: 'Generated', icon: Sparkles, className: 'bg-violet-50 text-violet-600 ring-violet-100' },
  csv: { label: 'CSV download', icon: FileSpreadsheet, className: 'bg-emerald-50 text-emerald-600 ring-emerald-100' },
  print: { label: 'Printed', icon: Printer, className: 'bg-sky-50 text-sky-600 ring-sky-100' },
} as const
