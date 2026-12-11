import { useCallback, useMemo } from 'react'
import { useSearchParams } from 'react-router-dom'
import { BRAND_STATUSES } from '@/lib/brands'
import type { BrandStatus } from '@/types/domain'
import { BRAND_SORT_OPTIONS, EMPTY_BRAND_FILTERS, type BrandFilters, type BrandSortKey } from '../directory'

const isSort = (v: string | null): v is BrandSortKey => BRAND_SORT_OPTIONS.some((o) => o.value === v)
const isStatus = (v: string | null): v is BrandStatus => BRAND_STATUSES.includes(v as BrandStatus)

/** Brand directory filters, sort and page, held in the URL (shareable, survive back-navigation). */
export function useBrandDirectoryState() {
  const [params, setParams] = useSearchParams()

  const filters: BrandFilters = useMemo(() => {
    const status = params.get('status')
    return {
      q: params.get('q') ?? '',
      industry: params.get('industry') ?? '',
      status: isStatus(status) ? status : '',
      pod: params.get('pod') ?? '',
      process: params.get('process') ?? '',
      attention: params.get('attention') === '1' ? '1' : '',
    }
  }, [params])

  const sortParam = params.get('sort')
  const sort: BrandSortKey = isSort(sortParam) ? sortParam : 'name-asc'
  const page = Math.max(1, Number(params.get('page')) || 1)

  const update = useCallback(
    (changes: Record<string, string>, resetPage = true) => {
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev)
          for (const [k, v] of Object.entries(changes)) {
            if (v) next.set(k, v)
            else next.delete(k)
          }
          if (resetPage) next.delete('page')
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
    page,
    setFilter: (key: keyof BrandFilters, value: string) => update({ [key]: value }),
    setSort: (value: BrandSortKey) => update({ sort: value === 'name-asc' ? '' : value }),
    setPage: (value: number) => update({ page: value > 1 ? String(value) : '' }, false),
    clearFilters: () => update(Object.fromEntries(Object.keys(EMPTY_BRAND_FILTERS).map((k) => [k, '']))),
    activeFilterCount: (Object.keys(EMPTY_BRAND_FILTERS) as Array<keyof BrandFilters>).filter((k) => filters[k]).length,
  }
}
