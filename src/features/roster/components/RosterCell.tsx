import { Plus, TriangleExclamationPoint } from 'lucide-react'
import type { CSSProperties } from 'react'
import { Tooltip } from '@/components/ui/Tooltip'
import { brandCode, CELL_META } from '@/lib/roster'
import { SHIFTS } from '@/lib/workforce'
import { findProcess } from '@/services/catalogService'
import type { Brand, Employee, LeaveTypeConfig } from '@/types/domain'
import { cn } from '@/utils/cn'
import { formatLongDate, parseIsoDate } from '@/utils/date'
import type { RosterCell } from '../model'

interface Props {
  cell: RosterCell
  employee: Employee
  brand?: Brand
  leaveType?: LeaveTypeConfig
  /** Cell belongs to another brand/process than the group in focus. */
  dimmed?: boolean
  /** Narrower cell for the mobile week view. */
  compact?: boolean
  onClick: () => void
}

const HATCH = { backgroundImage: 'repeating-linear-gradient(135deg, transparent 0 4px, rgb(148 163 184 / 0.18) 4px 5px)' }

/** One employee-day in the roster grid: colour-coded assignment or availability, with a rich tooltip. */
export function RosterCellButton({ cell, employee, brand, leaveType, dimmed, compact, onClick }: Props) {
  const meta = CELL_META[cell.kind]
  /** Non-blocking clash flagged on this cell (the blocking one is on the neighbouring day). */
  const warned = !cell.conflict && cell.issues.some((i) => i.code === 'overlap_next')
  const process = cell.entry?.processId ? findProcess(cell.entry.processId) : undefined
  const label =
    cell.kind === 'shift'
      ? `${brand?.name ?? cell.entry?.brandId} · ${process?.name ?? cell.entry?.processId}`
      : cell.kind === 'leave'
        ? (cell.availability.label ?? meta.label)
        : meta.label

  let body
  let tone: string
  let style: CSSProperties | undefined
  switch (cell.kind) {
    case 'shift': {
      const color = brand?.color ?? '#64748b'
      style = { backgroundColor: `${color}17`, boxShadow: `inset 0 3px 0 ${color}` }
      tone = 'text-foreground'
      body = (
        <>
          <span className="text-[10px] leading-none font-bold tracking-tight">{brand ? brandCode(brand.name) : '?'}</span>
          <span className="mt-0.5 text-[9px] leading-none font-medium text-muted">{process?.shortName ?? '—'}</span>
        </>
      )
      break
    }
    case 'unassigned':
      tone = 'border border-dashed border-slate-300 text-slate-300 hover:border-brand-400 hover:bg-brand-50 hover:text-brand-600 dark:border-slate-600'
      body = <Plus className="size-3.5" aria-hidden="true" />
      break
    case 'weekly_off':
      tone = 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
      body = <span className="text-[10px] font-semibold">WO</span>
      break
    case 'marked_off':
      tone = 'bg-indigo-50 text-indigo-600 ring-1 ring-indigo-200 ring-inset dark:bg-indigo-950'
      body = <span className="text-[10px] font-semibold">WO</span>
      break
    case 'marked_holiday':
      tone = 'bg-sky-50 text-sky-700 ring-1 ring-sky-200 ring-inset dark:bg-sky-950'
      body = <span className="text-[10px] font-semibold">H</span>
      break
    case 'leave':
      tone = 'bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-300'
      body = (
        <>
          <span className="text-[10px] leading-none font-bold">L</span>
          <span className="mt-0.5 text-[9px] leading-none font-medium">{leaveType?.code ?? ''}</span>
        </>
      )
      break
    case 'public_holiday':
      tone = 'bg-rose-50 text-rose-600 dark:bg-rose-950 dark:text-rose-300'
      body = <span className="text-[10px] font-semibold">PH</span>
      break
    default:
      tone = 'text-slate-400'
      style = HATCH
      body = <span className="text-[10px]">—</span>
  }

  const tip = (
    <div className="space-y-1">
      <p className="font-semibold">{employee.name}</p>
      <p className="text-white/70">{formatLongDate(parseIsoDate(cell.iso))}</p>
      <p className="flex items-center gap-1.5">
        {brand && cell.kind === 'shift' && <span className="size-2 rounded-full" style={{ backgroundColor: brand.color }} />}
        <span className="font-medium">{label}</span>
      </p>
      {cell.kind === 'shift' && cell.entry?.shift && (
        <p className="text-white/70">
          {SHIFTS[cell.entry.shift].label} shift · {SHIFTS[cell.entry.shift].hours}
        </p>
      )}
      {cell.availability.holiday && cell.kind !== 'public_holiday' && <p className="text-rose-300">Public holiday: {cell.availability.holiday}</p>}
      {cell.entry?.note && <p className="text-white/70 italic">“{cell.entry.note}”</p>}
      {cell.issues.map((i) => (
        <p key={i.code} className={i.level === 'error' ? 'font-medium text-rose-300' : 'text-amber-200'}>
          {i.level === 'error' ? 'Conflict: ' : ''}
          {i.message}
          {i.hint && <span className="block font-normal text-white/60">Fix: {i.hint}</span>}
        </p>
      ))}
      {!cell.issues.length && <p className="text-white/50">{meta.description}</p>}
      <p className="pt-0.5 text-[10px] tracking-wide text-white/40 uppercase">Click to edit</p>
    </div>
  )

  return (
    <Tooltip content={tip} className="flex">
      <button
        type="button"
        onClick={onClick}
        aria-label={`${employee.name}, ${cell.iso}: ${label}${cell.conflict ? ` (conflict: ${cell.issues.find((i) => i.level === 'error')?.message ?? ''})` : warned ? ' (warning: overlapping shift)' : ''}`}
        style={style}
        className={cn(
          'relative flex h-10 flex-col items-center justify-center rounded-lg transition-all hover:z-10 hover:scale-110 hover:shadow-md focus-visible:z-10',
          compact ? 'w-full min-w-9' : 'w-10',
          tone,
          cell.conflict && 'bg-danger/10! text-danger ring-2 ring-danger ring-inset',
          warned && 'ring-2 ring-amber-400 ring-inset',
          dimmed && 'opacity-30',
        )}
      >
        {body}
        {cell.conflict && <TriangleExclamationPoint className="absolute -top-1 -right-1 size-3.5 rounded-full bg-surface text-danger" aria-hidden="true" />}
        {cell.holidayDuty && <span className="absolute top-1 right-1 size-1.5 rounded-full bg-rose-500" aria-hidden="true" />}
        {warned && <TriangleExclamationPoint className="absolute -top-1 -right-1 size-3.5 rounded-full bg-surface text-amber-500" aria-hidden="true" />}
        {cell.entry && cell.entry.source === 'manual' && !cell.conflict && (
          <span className="absolute bottom-0.5 left-1/2 h-0.5 w-3 -translate-x-1/2 rounded-full bg-brand-500/60" aria-hidden="true" />
        )}
      </button>
    </Tooltip>
  )
}
