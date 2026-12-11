import { ArrowRight, Boxes, Building, CalendarOff, FileText, Search, SearchX, User, Workflow, type LucideIcon } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { useDismiss } from '@/hooks/useDismiss'
import { useBrands, useProcesses } from '@/hooks/useBrands'
import { usePods } from '@/hooks/usePods'
import { useEmployees } from '@/hooks/useEmployees'
import { cn } from '@/utils/cn'
import { buildSearchIndex, SEARCH_SUGGESTIONS, searchRecords, type SearchGroup, type SearchRecord } from './searchIndex'

const GROUP_ICONS: Record<SearchGroup, LucideIcon> = {
  Pages: FileText,
  Employees: User,
  Brands: Building,
  Pods: Boxes,
  Processes: Workflow,
  'Leave requests': CalendarOff,
}

export function GlobalSearch() {
  const navigate = useNavigate()
  const containerRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const [activeIndex, setActiveIndex] = useState(0)

  const employees = useEmployees()
  const brands = useBrands()
  const processes = useProcesses()
  const pods = usePods()
  // Pods are read inside the index builder; listing them as a dependency rebuilds it on pod edits.
  const index = useMemo(() => buildSearchIndex(employees, brands, processes), [employees, brands, processes, pods]) // eslint-disable-line react-hooks/exhaustive-deps
  const results = useMemo(() => searchRecords(index, query), [index, query])
  const close = useCallback(() => setOpen(false), [])
  useDismiss(containerRef, open, close)

  // ⌘K / Ctrl+K focuses search from anywhere.
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        inputRef.current?.focus()
        setOpen(true)
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [])

  const select = (r: SearchRecord) => {
    navigate(r.path)
    setQuery('')
    setOpen(false)
    inputRef.current?.blur()
  }

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setActiveIndex((i) => Math.min(i + 1, results.length - 1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActiveIndex((i) => Math.max(i - 1, 0))
    } else if (e.key === 'Enter' && results[activeIndex]) {
      e.preventDefault()
      select(results[activeIndex])
    }
  }


  return (
    <div ref={containerRef} className="relative w-full max-w-md">
      <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" aria-hidden="true" />
      <input
        ref={inputRef}
        type="search"
        role="combobox"
        aria-expanded={open}
        aria-controls="global-search-results"
        aria-label="Search employees, brands, pods and leave requests"
        placeholder="Search employees, brands, leaves…"
        value={query}
        onChange={(e) => {
          setQuery(e.target.value)
          setActiveIndex(0)
          setOpen(true)
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={onKeyDown}
        className="input h-10 rounded-xl border-transparent bg-surface-muted pr-14 pl-9 focus:bg-surface [&::-webkit-search-cancel-button]:hidden"
      />
      <kbd className="pointer-events-none absolute top-1/2 right-3 hidden -translate-y-1/2 rounded-md border border-border bg-surface px-1.5 py-0.5 font-sans text-[10px] font-medium text-muted sm:block">
        Ctrl K
      </kbd>

      {open && (
        <div id="global-search-results" role="listbox" className="popover absolute top-full right-0 left-0 z-50 mt-2 max-h-[70vh] overflow-y-auto p-2 sm:min-w-[26rem]">
          {query.trim() === '' ? (
            <div className="p-2">
              <p className="mb-2 text-xs font-medium text-muted">Try searching for</p>
              <div className="flex flex-wrap gap-1.5">
                {SEARCH_SUGGESTIONS.map((s) => (
                  <button
                    key={s}
                    type="button"
                    className="chip border border-border"
                    onClick={() => {
                      setQuery(s)
                      setActiveIndex(0)
                      inputRef.current?.focus()
                    }}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
          ) : results.length === 0 ? (
            <div className="flex flex-col items-center gap-2 px-4 py-8 text-center">
              <SearchX className="size-6 text-muted" aria-hidden="true" />
              <p className="text-sm font-medium">No results for “{query}”</p>
              <p className="text-xs text-muted">Try an employee name, ID, brand or pod.</p>
            </div>
          ) : (
            <ul>
              {results.map((r, i) => {
                const showHeading = i === 0 || results[i - 1].group !== r.group
                const Icon = GROUP_ICONS[r.group]
                return (
                  <li key={r.id}>
                    {showHeading && (
                      <p className="px-2.5 pt-2.5 pb-1 text-[11px] font-semibold tracking-wider text-muted uppercase">{r.group}</p>
                    )}
                    <button
                      type="button"
                      role="option"
                      aria-selected={i === activeIndex}
                      onMouseEnter={() => setActiveIndex(i)}
                      onClick={() => select(r)}
                      className={cn(
                        'group flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left transition-colors',
                        i === activeIndex && 'bg-brand-50',
                      )}
                    >
                      <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-surface-muted text-muted group-aria-selected:bg-white group-aria-selected:text-brand-600">
                        <Icon className="size-4" aria-hidden="true" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium">{r.title}</span>
                        <span className="block truncate text-xs text-muted">{r.subtitle}</span>
                      </span>
                      <ArrowRight className="size-4 shrink-0 text-brand-600 opacity-0 transition-opacity group-aria-selected:opacity-100" aria-hidden="true" />
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  )
}
