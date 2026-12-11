import type { ReactNode } from 'react'
import { brandCode } from '@/lib/roster'
import { SHIFTS } from '@/lib/workforce'
import type { Brand, LeaveTypeConfig, Process } from '@/types/domain'
import { cn } from '@/utils/cn'
import type { RosterCell, RosterModel, RosterRow } from '../model'

interface Props {
  model: RosterModel
  rows: RosterRow[]
  monthLabel: string
  brands: Map<string, Brand>
  processes: Process[]
  leaveTypes: Map<string, LeaveTypeConfig>
  status: string
  filterSummary: string
}

const KIND_CLASS: Record<string, string> = {
  unassigned: 'text-slate-300',
  weekly_off: 'bg-slate-100 text-slate-500',
  marked_off: 'bg-indigo-50 text-indigo-700',
  marked_holiday: 'bg-sky-50 text-sky-700',
  leave: 'bg-amber-50 text-amber-700',
  public_holiday: 'bg-rose-50 text-rose-700',
  inactive: 'text-slate-300',
  not_joined: 'text-slate-300',
}

/**
 * Print-only roster (A4 landscape). A fixed-layout table that always fits the
 * page width: no sticky columns or scroll containers, so the browser repeats
 * the day header on every page and never clips columns.
 */
export function RosterPrintView({ model, rows, monthLabel, brands, processes, leaveTypes, status, filterSummary }: Props) {
  const processById = new Map(processes.map((p) => [p.id, p]))
  const days = model.days

  const content = (cell: RosterCell) => {
    if (cell.kind === 'shift') {
      const b = brands.get(cell.entry?.brandId ?? '')
      return (
        <>
          <span className="block font-bold">{b ? brandCode(b.name) : '?'}</span>
          <span className="block">{processById.get(cell.entry?.processId ?? '')?.shortName ?? ''}</span>
        </>
      )
    }
    if (cell.kind === 'leave')
      return <span className="font-bold">L{cell.availability.leaveTypeId ? ` ${leaveTypes.get(cell.availability.leaveTypeId)?.code ?? ''}` : ''}</span>
    const code = { unassigned: '–', weekly_off: 'WO', marked_off: 'WO', marked_holiday: 'H', public_holiday: 'PH' }[cell.kind as string] ?? '·'
    return <span className="font-semibold">{code}</span>
  }

  const groups: Array<{ label: string; color: string; rows: RosterRow[] }> = []
  for (const r of rows) {
    const label = r.pod ? `Pod ${r.pod.name}` : 'No pod'
    const last = groups[groups.length - 1]
    if (last?.label === label) last.rows.push(r)
    else groups.push({ label, color: r.pod?.color ?? '#94a3b8', rows: [r] })
  }

  const usedBrands = [...new Set(rows.flatMap((r) => r.brandIds))].map((id) => brands.get(id)).filter((b): b is Brand => Boolean(b))
  const coverage = [...model.coverage.processes].sort((a, b) => (a.percent ?? 101) - (b.percent ?? 101))

  return (
    <div className="roster-print hidden text-slate-900 print:block">
      <header className="mb-[3mm] flex items-end justify-between border-b-2 border-slate-800 pb-[2mm]">
        <div>
          <p className="text-[7pt] font-semibold tracking-[0.2em] text-slate-500 uppercase">ROSTRIX · Workforce Intelligence</p>
          <h1 className="text-[15pt] leading-tight font-bold">Monthly Roster — {monthLabel}</h1>
          <p className="text-[7.5pt] text-slate-600">
            {rows.length} employees · coverage {model.kpis.coverage ?? '—'}% · {model.kpis.unassigned} unassigned · {model.kpis.conflicts} conflicts · {status}
            {filterSummary ? ` · ${filterSummary}` : ''}
          </p>
        </div>
        <p className="text-right text-[7pt] text-slate-500">Printed {new Date().toLocaleString('en-IN')}</p>
      </header>

      <table className="w-full table-fixed border-collapse text-[6.5pt] leading-[1.15]">
        <colgroup>
          <col style={{ width: '34mm' }} />
          {days.map((d) => (
            <col key={d.iso} />
          ))}
          <col style={{ width: '9mm' }} />
        </colgroup>
        <thead>
          <tr>
            <th className="border border-slate-300 bg-slate-100 px-[1mm] py-[0.8mm] text-left text-[7pt]">Employee</th>
            {days.map((d) => (
              <th
                key={d.iso}
                className={cn(
                  'border border-slate-300 py-[0.6mm] text-center font-semibold',
                  d.holiday ? 'bg-rose-100 text-rose-800' : d.isSunday ? 'bg-slate-200' : 'bg-slate-100',
                )}
              >
                <span className="block text-[7pt]">{d.day}</span>
                <span className="block text-[5.5pt] font-normal uppercase">{d.weekday.slice(0, 2)}</span>
              </th>
            ))}
            <th className="border border-slate-300 bg-slate-100 text-center text-[6pt]">Shifts</th>
          </tr>
        </thead>
        <tbody>
          {groups.map((g) => (
            <GroupRows key={g.label} label={g.label} color={g.color} span={days.length + 2}>
              {g.rows.map((r) => (
                <tr key={r.employee.id} className="break-inside-avoid">
                  <td className="border border-slate-300 px-[1mm] py-[0.5mm]">
                    <span className="block truncate text-[7pt] font-semibold">{r.employee.name}</span>
                    <span className="block truncate text-[5.5pt] text-slate-500">
                      {r.employee.id} · {SHIFTS[r.employee.shift].label}
                    </span>
                  </td>
                  {r.cells.map((c, i) => {
                    const day = days[i]
                    const brand = c.kind === 'shift' ? brands.get(c.entry?.brandId ?? '') : undefined
                    return (
                      <td
                        key={c.iso}
                        className={cn(
                          'border border-slate-300 py-[0.4mm] text-center',
                          c.conflict ? 'bg-red-100 text-red-700 outline outline-red-600 -outline-offset-1' : KIND_CLASS[c.kind],
                          !c.conflict && c.kind === 'unassigned' && day.isSunday && 'bg-slate-50',
                        )}
                        style={brand && !c.conflict ? { backgroundColor: `${brand.color}26`, boxShadow: `inset 0 1.5px 0 ${brand.color}` } : undefined}
                      >
                        {content(c)}
                      </td>
                    )
                  })}
                  <td className="border border-slate-300 text-center text-[7pt] font-bold">{r.counts.shifts}</td>
                </tr>
              ))}
            </GroupRows>
          ))}
          <tr className="break-inside-avoid">
            <td className="border border-slate-300 bg-slate-50 px-[1mm] py-[0.6mm] text-[6.5pt] font-semibold">Filled / required</td>
            {days.map((d) => {
              const t = model.coverage.byDate.get(d.iso)
              return (
                <td
                  key={d.iso}
                  className={cn(
                    'border border-slate-300 text-center text-[5.5pt]',
                    t && t.required > 0 && (t.shortage > 0 ? 'bg-amber-50 text-amber-800' : 'bg-emerald-50 text-emerald-800'),
                  )}
                >
                  {t && t.required > 0 ? (
                    <>
                      <span className="block font-bold">{t.filled}</span>
                      <span className="block">/{t.required}</span>
                    </>
                  ) : (
                    '–'
                  )}
                </td>
              )
            })}
            <td className="border border-slate-300 bg-slate-50" />
          </tr>
        </tbody>
      </table>

      <div className="mt-[2.5mm] flex flex-wrap gap-x-[4mm] gap-y-[1mm] text-[6.5pt] text-slate-600 break-inside-avoid">
        <span>
          <b>BRD PR</b> brand + process
        </span>
        <span>
          <b>WO</b> weekly off
        </span>
        <span>
          <b>L xx</b> approved leave
        </span>
        <span>
          <b>PH</b> public holiday
        </span>
        <span>
          <b>H</b> rostered holiday
        </span>
        <span>
          <b>–</b> unassigned
        </span>
        <span className="text-red-700">
          <b>red outline</b> conflict
        </span>
        {usedBrands.map((b) => (
          <span key={b.id}>
            <b style={{ color: b.color }}>{brandCode(b.name)}</b> {b.name}
          </span>
        ))}
        {[...processById.values()]
          .filter((p) => rows.some((r) => r.processIds.includes(p.id)))
          .map((p) => (
            <span key={p.id}>
              <b>{p.shortName}</b> {p.name}
            </span>
          ))}
      </div>

      <section className="break-before-page">
        <h2 className="mb-[2mm] border-b-2 border-slate-800 pb-[1.5mm] text-[12pt] font-bold">Coverage summary — {monthLabel}</h2>
        <table className="w-full border-collapse text-[7.5pt]">
          <thead>
            <tr className="bg-slate-100">
              {['Brand', 'Process', 'Min/day', 'Operating days', 'Required', 'Assigned', 'Shortage', 'Surplus', 'Understaffed days', 'Coverage'].map((h, i) => (
                <th key={h} className={cn('border border-slate-300 px-[1.5mm] py-[1mm]', i > 1 ? 'text-right' : 'text-left')}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {coverage.map((p) => (
              <tr key={p.key} className={cn('break-inside-avoid', p.shortage > 0 && 'bg-rose-50')}>
                <td className="border border-slate-300 px-[1.5mm] py-[0.8mm] font-semibold">
                  <span className="mr-[1mm] inline-block size-[2mm] rounded-full align-middle" style={{ backgroundColor: p.brand.color }} />
                  {p.brand.name}
                </td>
                <td className="border border-slate-300 px-[1.5mm]">{processById.get(p.processId)?.name ?? p.processId}</td>
                {[p.minStaff, p.operatingDays, p.required, p.assigned].map((v, i) => (
                  <td key={i} className="border border-slate-300 px-[1.5mm] text-right tabular-nums">
                    {v}
                  </td>
                ))}
                <td className={cn('border border-slate-300 px-[1.5mm] text-right font-semibold tabular-nums', p.shortage > 0 && 'text-red-700')}>
                  {p.shortage}
                </td>
                <td className="border border-slate-300 px-[1.5mm] text-right tabular-nums">{p.surplus}</td>
                <td className="border border-slate-300 px-[1.5mm] text-right tabular-nums">{p.understaffedDays}</td>
                <td className="border border-slate-300 px-[1.5mm] text-right font-semibold tabular-nums">{p.percent === null ? '—' : `${p.percent}%`}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  )
}

function GroupRows({ label, color, span, children }: { label: string; color: string; span: number; children: ReactNode }) {
  return (
    <>
      <tr className="break-after-avoid">
        <td colSpan={span} className="border border-slate-300 px-[1mm] py-[0.6mm] text-[7pt] font-bold" style={{ backgroundColor: `${color}22` }}>
          {label}
        </td>
      </tr>
      {children}
    </>
  )
}
