import { useProcesses } from '@/hooks/useBrands'
import { cn } from '@/utils/cn'

/** Coloured short-code pill for a process, e.g. "CS · Customer Support". */
export function ProcessBadge({ processId, full = false, className }: { processId: string; full?: boolean; className?: string }) {
  const process = useProcesses().find((p) => p.id === processId)
  const color = process?.color ?? '#64748b'
  return (
    <span
      className={cn('inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-semibold whitespace-nowrap ring-1 ring-inset', className)}
      style={{ color, backgroundColor: `${color}14`, ['--tw-ring-color' as string]: `${color}33` }}
      title={process?.name}
    >
      {process?.shortName ?? processId}
      {full && process && <span className="font-medium opacity-80">· {process.name}</span>}
    </span>
  )
}
