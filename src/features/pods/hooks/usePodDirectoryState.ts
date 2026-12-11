import { useCallback, useMemo } from 'react'
import { useSearchParams } from 'react-router-dom'
import { POD_STATUSES } from '@/lib/pods'
import type { PodStatus } from '@/types/domain'
import { EMPTY_POD_FILTERS, POD_HEALTH_OPTIONS, POD_SORT_OPTIONS, type PodFilters, type PodHealthFilter, type PodSortKey } from '../directory'

const oneOf = <T extends string>(list: readonly T[], v: string | null): T | '' => (v && (list as readonly string[]).includes(v) ? (v as T) : '')

/** Pod directory filters and sort, held in the URL. */
export function usePodDirectoryState() {
  const [params, setParams] = useSearchParams()

  const filters: PodFilters = useMemo(
    () => ({
      q: params.get('q') ?? '',
      status: oneOf<PodStatus>(POD_STATUSES, params.get('status')),
      health: oneOf<Exclude<PodHealthFilter, ''>>(
        POD_HEALTH_OPTIONS.map((o) => o.value),
        params.get('health'),
      ),
      brand: params.get('brand') ?? '',
      process: params.get('process') ?? '',
    }),
    [params],
  )

  const sortParam = params.get('sort')
  const sort: PodSortKey = POD_SORT_OPTIONS.some((o) => o.value === sortParam) ? (sortParam as PodSortKey) : 'name-asc'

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
    setFilter: (key: keyof PodFilters, value: string) => update({ [key]: value }),
    setSort: (value: PodSortKey) => update({ sort: value === 'name-asc' ? '' : value }),
    clearFilters: () => update(Object.fromEntries(Object.keys(EMPTY_POD_FILTERS).map((k) => [k, '']))),
    activeFilterCount: (Object.keys(EMPTY_POD_FILTERS) as Array<keyof PodFilters>).filter((k) => filters[k]).length,
  }
}
