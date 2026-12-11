import { Cloud, CloudOff, Download, History, Play, Search, Trash2, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { EmptyState } from '@/components/ui/EmptyState'
import { Pagination } from '@/components/ui/Pagination'
import { SectionCard } from '@/components/ui/SectionCard'
import { Select } from '@/components/ui/Select'
import { queryHistory, REPORT_TYPES, reportHistoryService, type HistorySort, type ReportAction, type ReportHistoryEntry, type ReportType } from '@/services/reportService'
import { cn } from '@/utils/cn'
import { formatRelativeTime } from '@/utils/date'
import { useHistoryStorage } from '../hooks/useReportHistory'
import { ACTION_META } from '../reportMeta'

const PAGE_SIZE = 8

interface Props {
  history: ReportHistoryEntry[]
  onRegenerate: (entry: ReportHistoryEntry) => void
  onDownload: (entry: ReportHistoryEntry) => void
  onClear: () => void
}

export function ReportHistory({ history, onRegenerate, onDownload, onClear }: Props) {
  const [search, setSearch] = useState('')
  const [type, setType] = useState<ReportType | ''>('')
  const [action, setAction] = useState<ReportAction | ''>('')
  const [sort, setSort] = useState<HistorySort>('newest')
  const [page, setPage] = useState(1)
  const storage = useHistoryStorage()

  const list = useMemo(() => queryHistory(history, { search, type, action, sort }), [history, search, type, action, sort])
  const pageCount = Math.max(1, Math.ceil(list.length / PAGE_SIZE))
  const current = Math.min(page, pageCount)
  const rows = list.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE)
  const filtered = Boolean(search || type || action)
  const reset = <T,>(set: (v: T) => void) => (v: T) => {
    set(v)
    setPage(1)
  }

  return (
    <SectionCard
      className="print:hidden"
      title="Report history"
      description={`${history.length} report${history.length === 1 ? '' : 's'} ${storage.mode === 'cloud' ? 'in the central history' : 'saved in this browser'}`}
      action={
        history.length > 0 && (
          <button type="button" className="btn btn-ghost h-8 text-xs text-danger" onClick={onClear}>
            <Trash2 className="size-3.5" />
            Clear history
          </button>
        )
      }
    >
      <p
        role="status"
        aria-label="History storage"
        className={cn(
          'mb-4 flex items-start gap-2 rounded-xl px-3 py-2 text-xs',
          storage.mode === 'cloud' ? 'bg-emerald-50 text-emerald-800' : storage.mode === 'error' ? 'bg-rose-50 text-rose-800' : 'bg-sky-50 text-sky-800',
        )}
      >
        {storage.mode === 'cloud' ? <Cloud className="mt-px size-3.5 shrink-0" aria-hidden="true" /> : <CloudOff className="mt-px size-3.5 shrink-0" aria-hidden="true" />}
        {storage.message}
      </p>
      {history.length === 0 ? (
        <EmptyState icon={History} title="No reports yet" description="Every report you generate, download or print is listed here so you can download or regenerate it later." />
      ) : (
        <div className="space-y-4">
          <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_11rem_10rem_10rem]">
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" aria-hidden="true" />
              <input type="search" className="input pr-9 pl-9" placeholder="Search history…" value={search} onChange={(e) => reset(setSearch)(e.target.value)} aria-label="Search report history" />
              {search && (
                <button type="button" className="absolute top-1/2 right-2 grid size-6 -translate-y-1/2 place-items-center rounded-md text-muted hover:bg-surface-muted" onClick={() => reset(setSearch)('')} aria-label="Clear history search">
                  <X className="size-3.5" />
                </button>
              )}
            </div>
            <Select aria-label="History category" value={type} onChange={(e) => reset(setType)(e.target.value as ReportType | '')}>
              <option value="">All categories</option>
              {REPORT_TYPES.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.label}
                </option>
              ))}
            </Select>
            <Select aria-label="History action" value={action} onChange={(e) => reset(setAction)(e.target.value as ReportAction | '')}>
              <option value="">All actions</option>
              {(Object.keys(ACTION_META) as ReportAction[]).map((a) => (
                <option key={a} value={a}>
                  {ACTION_META[a].label}
                </option>
              ))}
            </Select>
            <Select aria-label="Sort history" value={sort} onChange={(e) => reset(setSort)(e.target.value as HistorySort)}>
              <option value="newest">Newest first</option>
              <option value="oldest">Oldest first</option>
              <option value="category">Category A–Z</option>
            </Select>
          </div>

          {rows.length === 0 ? (
            <EmptyState
              icon={Search}
              title="No matching reports"
              description="Try another search or category."
              action={
                filtered && (
                  <button
                    type="button"
                    className="btn btn-secondary h-9 text-xs"
                    onClick={() => {
                      setSearch('')
                      setType('')
                      setAction('')
                      setPage(1)
                    }}
                  >
                    Clear filters
                  </button>
                )
              }
            />
          ) : (
            <ul className="divide-y divide-border rounded-xl border border-border" aria-label="Report history entries">
              {rows.map((h) => {
                const meta = ACTION_META[h.action]
                return (
                  <li key={h.id} className="flex flex-col gap-3 p-3 transition-colors hover:bg-violet-50/30 sm:flex-row sm:items-center">
                    <div className="flex min-w-0 flex-1 items-start gap-3">
                      <span className={cn('grid size-9 shrink-0 place-items-center rounded-xl ring-1', meta.className)}>
                        <meta.icon className="size-4" aria-hidden="true" />
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold">{h.title}</p>
                        <p className="truncate text-xs text-muted" title={h.scope}>
                          {h.scope}
                        </p>
                        <p className="mt-0.5 text-[11px] text-muted">
                          {meta.label} · {h.rows} row{h.rows === 1 ? '' : 's'}{h.createdBy ? ` · by ${h.createdBy}` : ''} · <time dateTime={h.createdAt} title={new Date(h.createdAt).toLocaleString('en-IN')}>{formatRelativeTime(h.createdAt)}</time>
                        </p>
                      </div>
                    </div>
                    <div className="flex shrink-0 gap-1.5 pl-12 sm:pl-0">
                      <button type="button" className="btn btn-secondary h-8 px-2.5 text-xs" onClick={() => onDownload(h)} aria-label={`Download ${h.title} as CSV`} title="Download CSV with current data">
                        <Download className="size-3.5" />
                        CSV
                      </button>
                      <button type="button" className="btn btn-secondary h-8 px-2.5 text-xs" onClick={() => onRegenerate(h)} aria-label={`Regenerate ${h.title}`}>
                        <Play className="size-3.5" />
                        Regenerate
                      </button>
                      <button type="button" className="btn btn-ghost size-8 px-0 text-danger" onClick={() => reportHistoryService.remove(h.id)} aria-label={`Delete ${h.title} from history`} title="Delete">
                        <Trash2 className="size-3.5" />
                      </button>
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
          {list.length > PAGE_SIZE && <Pagination page={current} pageSize={PAGE_SIZE} total={list.length} onChange={setPage} itemLabel="reports" />}
          <p className="text-[11px] text-muted">Downloads and regenerations use the saved filters with today’s data.</p>
        </div>
      )}
    </SectionCard>
  )
}
