/**
 * Excel (.xlsx) export of the monthly roster, built with ExcelJS (loaded on
 * demand so it never weighs on the initial roster bundle).
 *
 * Sheets: Roster (employee × day, colour-coded, frozen headers, print-ready),
 * Coverage (brand-process × day), Daily summary and Legend.
 */
import type { Fill, Worksheet } from 'exceljs'
import { brandCode } from '@/lib/roster'
import { SHIFTS, formatWeeklyOff } from '@/lib/workforce'
import type { Brand, LeaveTypeConfig, Pod, Process } from '@/types/domain'
import type { RosterCell, RosterModel, RosterRow } from './model'

export interface WorkbookInput {
  model: RosterModel
  rows: RosterRow[]
  monthLabel: string
  brands: Map<string, Brand>
  processes: Process[]
  pods: Pod[]
  leaveTypes: Map<string, LeaveTypeConfig>
  /** e.g. "Saved revision 3" or "Includes unsaved changes". */
  status: string
  /** Human description of active filters ('' when none). */
  filterSummary: string
}

const INK = 'FF1E1B4B'
const MUTED = 'FF64748B'
const BORDER = 'FFE2E8F0'
const HEADER_FILL = 'FFEEF2FF'

/** Excel stores dates without a time zone: build the date in UTC so it never shifts a day. */
const excelDate = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d))
}

const solid = (argb: string): Fill => ({ type: 'pattern', pattern: 'solid', fgColor: { argb } })

/** Hex colour mixed with white (`amount` of the colour, 0–1) → ARGB. */
function tint(hex: string, amount: number): string {
  const h = hex.replace('#', '')
  const n = parseInt(h.length === 3 ? h.replace(/./g, (c) => c + c) : h, 16)
  const mix = (c: number) =>
    Math.round(255 - (255 - c) * amount)
      .toString(16)
      .padStart(2, '0')
  return `FF${mix((n >> 16) & 255)}${mix((n >> 8) & 255)}${mix(n & 255)}`.toUpperCase()
}

const CELL_STYLE: Record<string, { fill: string; font: string }> = {
  unassigned: { fill: 'FFFFFFFF', font: 'FFCBD5E1' },
  weekly_off: { fill: 'FFF1F5F9', font: MUTED },
  marked_off: { fill: 'FFE0E7FF', font: 'FF4338CA' },
  marked_holiday: { fill: 'FFE0F2FE', font: 'FF0369A1' },
  leave: { fill: 'FFFEF3C7', font: 'FFB45309' },
  public_holiday: { fill: 'FFFFE4E6', font: 'FFBE123C' },
  inactive: { fill: 'FFF8FAFC', font: 'FF94A3B8' },
  not_joined: { fill: 'FFF8FAFC', font: 'FF94A3B8' },
  conflict: { fill: 'FFFEE2E2', font: 'FFB91C1C' },
}

function thinBorders(ws: Worksheet, fromRow: number, toRow: number, fromCol: number, toCol: number) {
  for (let r = fromRow; r <= toRow; r++) {
    for (let c = fromCol; c <= toCol; c++) {
      ws.getCell(r, c).border = {
        top: { style: 'thin', color: { argb: BORDER } },
        left: { style: 'thin', color: { argb: BORDER } },
        bottom: { style: 'thin', color: { argb: BORDER } },
        right: { style: 'thin', color: { argb: BORDER } },
      }
    }
  }
}

function titleBlock(ws: Worksheet, title: string, subtitle: string, lastCol: number) {
  ws.mergeCells(1, 1, 1, lastCol)
  ws.mergeCells(2, 1, 2, lastCol)
  const t = ws.getCell(1, 1)
  t.value = title
  t.font = { bold: true, size: 16, color: { argb: INK } }
  ws.getRow(1).height = 26
  const s = ws.getCell(2, 1)
  s.value = subtitle
  s.font = { size: 10, color: { argb: MUTED } }
}

function styleHeader(ws: Worksheet, rowNo: number, lastCol: number) {
  const row = ws.getRow(rowNo)
  row.height = 32
  for (let c = 1; c <= lastCol; c++) {
    const cell = row.getCell(c)
    cell.font = { bold: true, size: 10, color: { argb: INK } }
    cell.fill = solid(HEADER_FILL)
    cell.alignment = { vertical: 'middle', horizontal: c > 1 ? 'center' : 'left', wrapText: true }
  }
}

function pageSetup(ws: Worksheet, headerRow: number) {
  ws.pageSetup = {
    orientation: 'landscape',
    paperSize: 9, // A4
    fitToPage: true,
    fitToWidth: 1,
    fitToHeight: 0,
    margins: { left: 0.3, right: 0.3, top: 0.4, bottom: 0.4, header: 0.2, footer: 0.2 },
    printTitlesRow: `${headerRow}:${headerRow}`,
  }
  ws.headerFooter = { oddFooter: '&L&8ROSTRIX monthly roster&R&8Page &P of &N' }
}

/** Builds the workbook (no browser APIs — also used by the automated tests). */
export async function buildRosterWorkbook(input: WorkbookInput) {
  const { default: ExcelJS } = await import('exceljs')
  const { model, rows, monthLabel, brands, processes, leaveTypes } = input
  const processById = new Map(processes.map((p) => [p.id, p]))
  const wb = new ExcelJS.Workbook()
  wb.creator = 'ROSTRIX'
  wb.created = new Date()
  const generated = new Date().toLocaleString('en-IN')
  const subtitle = [`Generated ${generated}`, input.status, input.filterSummary].filter(Boolean).join('  ·  ')
  const days = model.days

  /* --------------------------------- Roster --------------------------------- */
  const ws = wb.addWorksheet('Roster', { views: [{ state: 'frozen', xSplit: 2, ySplit: 4 }] })
  const fixed = ['Employee', 'Employee ID', 'Pod', 'Designation', 'Default shift', 'Weekly off']
  const totals = ['Shifts', 'Open', 'Offs', 'Leave', 'Holidays', 'Conflicts']
  const dayStart = fixed.length + 1
  const lastCol = fixed.length + days.length + totals.length
  titleBlock(ws, `Monthly Roster — ${monthLabel}`, subtitle, lastCol)

  const header = ws.getRow(4)
  fixed.forEach((h, i) => (header.getCell(i + 1).value = h))
  days.forEach((d, i) => (header.getCell(dayStart + i).value = `${String(d.day).padStart(2, '0')}\n${d.weekday}`))
  totals.forEach((h, i) => (header.getCell(dayStart + days.length + i).value = h))
  styleHeader(ws, 4, lastCol)
  days.forEach((d, i) => {
    const cell = header.getCell(dayStart + i)
    if (d.holiday) {
      cell.fill = solid('FFFFE4E6')
      cell.font = { bold: true, size: 10, color: { argb: 'FFBE123C' } }
      cell.note = d.holiday
    } else if (d.isSunday) cell.fill = solid('FFE2E8F0')
  })

  ws.getColumn(1).width = 24
  ws.getColumn(2).width = 11
  ws.getColumn(3).width = 10
  ws.getColumn(4).width = 20
  ws.getColumn(5).width = 11
  ws.getColumn(6).width = 14
  for (let i = 0; i < days.length; i++) ws.getColumn(dayStart + i).width = 8.5
  for (let i = 0; i < totals.length; i++) ws.getColumn(dayStart + days.length + i).width = 8

  const label = (cell: RosterCell): string => {
    switch (cell.kind) {
      case 'shift': {
        const b = brands.get(cell.entry?.brandId ?? '')
        const p = processById.get(cell.entry?.processId ?? '')
        return `${b ? brandCode(b.name) : cell.entry?.brandId} ${p?.shortName ?? ''}\n${cell.entry?.shift ? SHIFTS[cell.entry.shift].label : ''}`.trim()
      }
      case 'unassigned':
        return '—'
      case 'weekly_off':
      case 'marked_off':
        return 'WO'
      case 'marked_holiday':
        return 'H'
      case 'leave':
        return `L ${cell.availability.leaveTypeId ? (leaveTypes.get(cell.availability.leaveTypeId)?.code ?? '') : 'EXT'}`.trim()
      case 'public_holiday':
        return 'PH'
      default:
        return '·'
    }
  }

  let r = 5
  let lastPod = ''
  for (const row of rows) {
    const podName = row.pod ? `Pod ${row.pod.name}` : 'No pod'
    if (podName !== lastPod) {
      ws.mergeCells(r, 1, r, lastCol)
      const g = ws.getCell(r, 1)
      g.value = podName
      g.font = { bold: true, size: 11, color: { argb: INK } }
      g.fill = solid(row.pod ? tint(row.pod.color, 0.15) : 'FFF1F5F9')
      ws.getRow(r).height = 20
      lastPod = podName
      r++
    }
    const x = ws.getRow(r)
    const e = row.employee
    x.values = [
      e.name,
      e.id,
      row.pod?.name ?? '',
      e.designation,
      SHIFTS[e.shift].label,
      formatWeeklyOff(e.weeklyOff),
      ...row.cells.map(label),
      row.counts.shifts,
      row.counts.unassigned,
      row.counts.weeklyOffs + row.counts.markedOff,
      row.counts.leave,
      row.counts.holidays,
      row.counts.conflicts,
    ]
    x.height = 28
    x.getCell(1).font = { bold: true, size: 10 }
    for (let c = 2; c <= fixed.length; c++) x.getCell(c).font = { size: 9, color: { argb: MUTED } }
    for (let c = 1; c <= fixed.length; c++) x.getCell(c).alignment = { vertical: 'middle', wrapText: c === 6 }
    row.cells.forEach((cell, i) => {
      const xc = x.getCell(dayStart + i)
      xc.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true }
      if (cell.conflict) {
        xc.fill = solid(CELL_STYLE.conflict.fill)
        xc.font = { bold: true, size: 8, color: { argb: CELL_STYLE.conflict.font } }
        xc.note = cell.issues
          .filter((i2) => i2.level === 'error')
          .map((i2) => i2.message)
          .join('\n')
      } else if (cell.kind === 'shift') {
        const color = brands.get(cell.entry?.brandId ?? '')?.color ?? '#64748b'
        xc.fill = solid(tint(color, 0.22))
        xc.font = { bold: true, size: 8, color: { argb: INK } }
        const p = processById.get(cell.entry?.processId ?? '')
        xc.note = `${brands.get(cell.entry?.brandId ?? '')?.name ?? ''} · ${p?.name ?? ''}${cell.entry?.note ? `\n${cell.entry.note}` : ''}`
      } else {
        const s = CELL_STYLE[cell.kind] ?? CELL_STYLE.inactive
        xc.fill = solid(s.fill)
        xc.font = { size: 8, bold: cell.kind !== 'unassigned', color: { argb: s.font } }
        if (cell.kind === 'leave' && cell.availability.label) xc.note = cell.availability.label
      }
    })
    for (let i = 0; i < totals.length; i++) {
      const tc = x.getCell(dayStart + days.length + i)
      tc.alignment = { vertical: 'middle', horizontal: 'center' }
      tc.font = { bold: i === 0, size: 10, color: { argb: i === 5 && row.counts.conflicts ? 'FFB91C1C' : INK } }
    }
    r++
  }
  thinBorders(ws, 4, r - 1, 1, lastCol)
  ws.autoFilter = { from: { row: 4, column: 1 }, to: { row: 4, column: lastCol } }
  pageSetup(ws, 4)

  /* -------------------------------- Coverage -------------------------------- */
  const cs = wb.addWorksheet('Coverage', { views: [{ state: 'frozen', xSplit: 2, ySplit: 4 }] })
  const cFixed = ['Brand', 'Process', 'Pod', 'Min staff/day', 'Operating days', 'Required', 'Assigned', 'Shortage', 'Surplus', 'Coverage %']
  const cDayStart = cFixed.length + 1
  const cLast = cFixed.length + days.length
  titleBlock(cs, `Coverage — ${monthLabel}`, `Assigned / required per brand-process and day · overall ${model.coverage.percent ?? '—'}%`, cLast)
  const ch = cs.getRow(4)
  cFixed.forEach((h, i) => (ch.getCell(i + 1).value = h))
  days.forEach((d, i) => (ch.getCell(cDayStart + i).value = `${String(d.day).padStart(2, '0')}\n${d.weekday}`))
  styleHeader(cs, 4, cLast)
  cs.getColumn(1).width = 20
  cs.getColumn(2).width = 24
  cs.getColumn(3).width = 10
  for (let c = 4; c <= cFixed.length; c++) cs.getColumn(c).width = 11
  for (let i = 0; i < days.length; i++) cs.getColumn(cDayStart + i).width = 6.5
  const podNames = new Map(input.pods.map((p) => [p.id, p.name]))
  let cr = 5
  for (const p of [...model.coverage.processes].sort((a, b) => (a.percent ?? 101) - (b.percent ?? 101))) {
    const row = cs.getRow(cr)
    row.values = [
      p.brand.name,
      processById.get(p.processId)?.name ?? p.processId,
      podNames.get(p.brand.podId) ?? '',
      p.minStaff,
      p.operatingDays,
      p.required,
      p.assigned,
      p.shortage,
      p.surplus,
      p.percent === null ? '' : p.percent / 100,
      ...days.map((d) => {
        const s = p.days.get(d.iso)
        return s ? `${s.assigned}/${s.required}` : ''
      }),
    ]
    row.getCell(10).numFmt = '0.0%'
    row.getCell(8).font = { bold: p.shortage > 0, color: { argb: p.shortage ? 'FFB91C1C' : INK } }
    days.forEach((d, i) => {
      const s = p.days.get(d.iso)
      const c = row.getCell(cDayStart + i)
      c.alignment = { horizontal: 'center' }
      c.font = { size: 8 }
      c.fill = solid(!s ? 'FFF8FAFC' : s.assigned === 0 ? 'FFFECACA' : s.shortage > 0 ? 'FFFEF3C7' : s.surplus > 0 ? 'FFE0F2FE' : 'FFDCFCE7')
    })
    cr++
  }
  thinBorders(cs, 4, cr - 1, 1, cLast)
  pageSetup(cs, 4)

  /* ------------------------------ Daily summary ----------------------------- */
  const ds = wb.addWorksheet('Daily summary', { views: [{ state: 'frozen', ySplit: 4 }] })
  const dHead = [
    'Date',
    'Day',
    'Public holiday',
    'Required',
    'Filled',
    'Shortage',
    'Surplus',
    'Coverage %',
    'On duty',
    'On leave',
    'Weekly off / holiday',
    'Unassigned',
    'Conflicts',
  ]
  titleBlock(ds, `Daily staffing summary — ${monthLabel}`, 'All employees in the roster (filters not applied)', dHead.length)
  ds.getRow(4).values = dHead
  styleHeader(ds, 4, dHead.length)
  ds.columns.forEach((c, i) => (c.width = i === 2 ? 22 : i === 10 ? 18 : 12))
  days.forEach((d, i) => {
    const t = model.coverage.byDate.get(d.iso)
    const cells = model.rows.map((x) => x.cellByDate.get(d.iso)!)
    const row = ds.getRow(5 + i)
    row.values = [
      excelDate(d.iso),
      d.weekday,
      d.holiday ?? '',
      t?.required ?? 0,
      t?.filled ?? 0,
      t?.shortage ?? 0,
      t?.surplus ?? 0,
      t?.percent == null ? '' : t.percent / 100,
      cells.filter((c) => c.kind === 'shift' && !c.conflict).length,
      cells.filter((c) => c.availability.status === 'leave').length,
      cells.filter((c) => ['weekly_off', 'marked_off', 'marked_holiday', 'public_holiday'].includes(c.kind)).length,
      cells.filter((c) => c.kind === 'unassigned').length,
      cells.filter((c) => c.conflict).length,
    ]
    row.getCell(1).numFmt = 'dd mmm yyyy'
    row.getCell(8).numFmt = '0.0%'
    if (d.holiday || d.isSunday) row.getCell(2).fill = solid(d.holiday ? 'FFFFE4E6' : 'FFF1F5F9')
    if (t?.shortage) row.getCell(6).font = { bold: true, color: { argb: 'FFB91C1C' } }
  })
  thinBorders(ds, 4, 4 + days.length, 1, dHead.length)
  pageSetup(ds, 4)

  /* --------------------------------- Legend --------------------------------- */
  const ls = wb.addWorksheet('Legend')
  ls.getColumn(1).width = 14
  ls.getColumn(2).width = 60
  ls.getCell(1, 1).value = 'Roster codes'
  ls.getCell(1, 1).font = { bold: true, size: 14, color: { argb: INK } }
  const legend: Array<[string, string, string]> = [
    ['LUM CS', 'Assigned shift: brand code + process code, shift on second line (cell colour = brand)', 'FFE0E7FF'],
    ['—', 'Available but unassigned', 'FFFFFFFF'],
    ['WO', 'Weekly off (regular or rostered)', CELL_STYLE.weekly_off.fill],
    ['L xx', 'Approved leave (leave type code)', CELL_STYLE.leave.fill],
    ['PH', 'Public holiday', CELL_STYLE.public_holiday.fill],
    ['H', 'Rostered holiday', CELL_STYLE.marked_holiday.fill],
    ['Red cell', 'Conflict — breaks a rule (see cell note)', CELL_STYLE.conflict.fill],
    ['·', 'Inactive / not yet joined', CELL_STYLE.inactive.fill],
  ]
  legend.forEach(([code, text, fill], i) => {
    const a = ls.getCell(3 + i, 1)
    a.value = code
    a.fill = solid(fill)
    a.font = { bold: true }
    a.alignment = { horizontal: 'center' }
    ls.getCell(3 + i, 2).value = text
  })
  const brandRows = [...brands.values()]
  ls.getCell(13, 1).value = 'Brand codes'
  ls.getCell(13, 1).font = { bold: true, size: 12, color: { argb: INK } }
  brandRows.forEach((b, i) => {
    const a = ls.getCell(14 + i, 1)
    a.value = brandCode(b.name)
    a.fill = solid(tint(b.color, 0.22))
    a.font = { bold: true }
    a.alignment = { horizontal: 'center' }
    ls.getCell(14 + i, 2).value = `${b.name} (${b.id})`
  })

  return wb
}

/** Builds the workbook and downloads it as `rostrix-roster-<month>.xlsx`. */
export async function exportRosterWorkbook(input: WorkbookInput): Promise<void> {
  const wb = await buildRosterWorkbook(input)
  const buffer = await wb.xlsx.writeBuffer()
  const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `rostrix-roster-${input.model.month}.xlsx`
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
