export type CsvCell = string | number | null | undefined

function escapeCell(cell: CsvCell): string {
  const value = cell == null ? '' : String(cell)
  return /[",\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value
}

/** Builds a CSV file from rows and triggers a browser download. */
export function downloadCsv(filename: string, rows: CsvCell[][]): void {
  const csv = rows.map((row) => row.map(escapeCell).join(',')).join('\r\n')
  // BOM so Excel opens UTF-8 (en dashes, ₹, etc.) correctly.
  const blob = new Blob(['﻿', csv], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}
