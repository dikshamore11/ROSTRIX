import { useCallback, useMemo } from 'react'
import { useSearchParams } from 'react-router-dom'
import { PROCESS_CATEGORIES, PROCESS_PRIORITIES, PROCESS_STATUSES } from '@/lib/processes'
import type { ProcessCategory, ProcessPriority, ProcessStatus } from '@/types/domain'
import { COVERAGE_FILTER_OPTIONS, EMPTY_PROCESS_FILTERS, PROCESS_SORT_OPTIONS, type CoverageFilter, type ProcessFilters, type ProcessSortKey } from '../directory'

const oneOf = <T extends string>(list: readonly T[], v: string | null): T | '' => (v && (list as readonly string[]).includes(v) ? (v as T) : '')

/** Process directory filters, sort and page, held in the URL. */
export function useProcessDirectoryState() {
  const [params, setParams] = useSearchParams()

  const filters: ProcessFilters = useMemo(() => {
    const type = params.get('type')
    return {
      q: params.get('q') ?? '',
      category: oneOf<ProcessCategory>(PROCESS_CATEGORIES, params.get('category')),
      status: oneOf<ProcessStatus>(PROCESS_STATUSES, params.get('status')),
      priority: oneOf<ProcessPriority>(PROCESS_PRIORITIES, params.get('priority')),
      coverage: oneOf<Exclude<CoverageFilter, ''>>(
        COVERAGE_FILTER_OPTIONS.map((o) => o.value),
        params.get('coverage'),
      ),
      type: type === 'standard' || type === 'custom' ? type : '',
    }
  }, [params])

  const sortParam = params.get('sort')
  const sort: ProcessSortKey = PROCESS_SORT_OPTIONS.some((o) => o.value === sortParam) ? (sortParam as ProcessSortKey) : 'priority'

  const update = useCallback(
    (changes: Record<string, string>) => {
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev)
          for (const [k, v] of Object.entries(changes)) {
            if (v) next.set(k, v)
            else next.delete(k)
          }
          return next
        },
        { replace: true },
      )
    },
    [setParams],
  )

  return {
    filters,
    sort,
    setFilter: (key: keyof ProcessFilters, value: string) => update({ [key]: value }),
    setSort: (value: ProcessSortKey) => update({ sort: value === 'priority' ? '' : value }),
    clearFilters: () => update(Object.fromEntries(Object.keys(EMPTY_PROCESS_FILTERS).map((k) => [k, '']))),
    activeFilterCount: (Object.keys(EMPTY_PROCESS_FILTERS) as Array<keyof ProcessFilters>).filter((k) => filters[k]).length,
  }
}
