import { useMemo, useState } from 'react'
import { compareCells, type ReportResult } from '@/services/reportService'

export const PAGE_SIZE = 15

type Sort = { key: string; dir: 'asc' | 'desc' } | null

export function useReportView(result: ReportResult) {
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState<Sort>(null)
  const [page, setPage] = useState(1)

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase()
    const filtered = q ? result.rows.filter((r) => result.columns.some((c) => String(r[c.key] ?? '').toLowerCase().includes(q))) : result.rows
    if (!sort) return filtered
    const sorted = [...filtered].sort((a, b) => compareCells(a[sort.key], b[sort.key]))
    return sort.dir === 'desc' ? sorted.reverse() : sorted
  }, [result, query, sort])

  const toggleSort = (key: string) => {
    setSort((s) => (s?.key !== key ? { key, dir: 'asc' } : s.dir === 'asc' ? { key, dir: 'desc' } : null))
    setPage(1)
  }
  const search = (q: string) => {
    setQuery(q)
    setPage(1)
  }
  const pageCount = Math.max(1, Math.ceil(rows.length / PAGE_SIZE))
  return { rows, query, search, sort, toggleSort, page: Math.min(page, pageCount), setPage }
}

export type ReportView = ReturnType<typeof useReportView>
