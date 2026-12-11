import { ArrowDown, ArrowUp, ArrowUpDown, FileSearch, Search, X } from 'lucide-react'
import { Link } from 'react-router-dom'
import { EmptyState } from '@/components/ui/EmptyState'
import { Pagination } from '@/components/ui/Pagination'
import { formatCell, type ReportResult, type ReportRow } from '@/services/reportService'
import { PAGE_SIZE, type ReportView } from '../hooks/useReportView'
import { cn } from '@/utils/cn'


/** Screen preview: search, sortable headers, pagination. */
export function ReportTable({ result, view }: { result: ReportResult; view: ReportView }) {
  const { rows, query, search, sort, toggleSort, page, setPage } = view
  const pageRows = rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)
  const first = result.columns[0]?.key

  return (
    <div className="space-y-4">
      <div className="relative max-w-sm">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" aria-hidden="true" />
        <input type="search" className="input pr-9 pl-9" placeholder="Search this report…" value={query} onChange={(e) => search(e.target.value)} aria-label="Search report rows" />
        {query && (
          <button type="button" className="absolute top-1/2 right-2 grid size-6 -translate-y-1/2 place-items-center rounded-md text-muted hover:bg-surface-muted" onClick={() => search('')} aria-label="Clear search">
            <X className="size-3.5" />
          </button>
        )}
      </div>

      {rows.length === 0 ? (
        <EmptyState icon={FileSearch} title={query ? 'No matching rows' : 'No data for these filters'} description={query ? 'Try a different search term.' : 'Widen the period or clear a filter.'} />
      ) : (
        <>
          <div className="overflow-x-auto rounded-xl border border-border">
            <table className="w-full min-w-max text-sm">
              <thead className="bg-surface-muted/70 text-left text-xs text-muted">
                <tr>
                  {result.columns.map((c) => {
                    const active = sort?.key === c.key
                    const Icon = !active ? ArrowUpDown : sort.dir === 'asc' ? ArrowUp : ArrowDown
                    const numeric = c.kind === 'number' || c.kind === 'percent'
                    return (
                      <th key={c.key} scope="col" aria-sort={active ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'} className={cn('px-3 py-2.5 font-semibold', numeric && 'text-right')}>
                        <button type="button" onClick={() => toggleSort(c.key)} className={cn('inline-flex items-center gap-1 hover:text-foreground', active && 'text-brand-700')}>
                          {c.label}
                          <Icon className={cn('size-3', !active && 'opacity-40')} aria-hidden="true" />
                        </button>
                      </th>
                    )
                  })}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {pageRows.map((row) => (
                  <tr key={row.id} className="transition-colors hover:bg-brand-50/40">
                    {result.columns.map((c) => {
                      const numeric = c.kind === 'number' || c.kind === 'percent'
                      const text = formatCell(row[c.key], c.kind)
                      return (
                        <td key={c.key} className={cn('max-w-72 truncate px-3 py-2.5', numeric && 'text-right tabular-nums')} title={text.length > 40 ? text : undefined}>
                          {c.key === first && row.href ? (
                            <Link to={row.href} className="font-medium text-foreground hover:text-brand-700">
                              {text}
                            </Link>
                          ) : (
                            text
                          )}
                        </td>
                      )
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination page={page} pageSize={PAGE_SIZE} total={rows.length} onChange={setPage} itemLabel="rows" />
        </>
      )}
    </div>
  )
}

/** Full, unpaginated table rendered only when printing. */
export function PrintTable({ result, rows }: { result: ReportResult; rows: ReportRow[] }) {
  return (
    <table className="w-full border-collapse text-[10px]">
      <thead>
        <tr>
          {result.columns.map((c) => (
            <th key={c.key} className="border-b border-slate-400 px-1.5 py-1 text-left font-semibold">
              {c.label}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.id} className="break-inside-avoid">
            {result.columns.map((c) => (
              <td key={c.key} className="border-b border-slate-200 px-1.5 py-1 align-top">
                {formatCell(row[c.key], c.kind)}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  )
}
