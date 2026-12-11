import { useCallback, useMemo } from 'react'
import { useSearchParams } from 'react-router-dom'
import { DESIGNATIONS, EMPLOYMENT_STATUSES } from '@/lib/workforce'
import type { Designation, EmploymentStatus } from '@/types/domain'
import { EMPTY_FILTERS, SORT_OPTIONS, type DirectoryFilters, type SortKey } from '../directory'

const isSortKey = (v: string | null): v is SortKey => SORT_OPTIONS.some((o) => o.value === v)
const isStatus = (v: string | null): v is EmploymentStatus => EMPLOYMENT_STATUSES.includes(v as EmploymentStatus)
const isRole = (v: string | null): v is Designation => DESIGNATIONS.includes(v as Designation)

/**
 * Directory filters, sort and page live in the URL so they survive
 * navigating to a profile and back, and can be shared as links.
 */
export function useDirectoryState() {
  const [params, setParams] = useSearchParams()

  const filters: DirectoryFilters = useMemo(() => {
    const status = params.get('status')
    const role = params.get('role')
    return {
      q: params.get('q') ?? '',
      pod: params.get('pod') ?? '',
      brand: params.get('brand') ?? '',
      status: isStatus(status) ? status : '',
      role: isRole(role) ? role : '',
    }
  }, [params])

  const sortParam = params.get('sort')
  const sort: SortKey = isSortKey(sortParam) ? sortParam : 'name-asc'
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
    setFilter: (key: keyof DirectoryFilters, value: string) => update({ [key]: value }),
    setSort: (value: SortKey) => update({ sort: value === 'name-asc' ? '' : value }),
    setPage: (value: number) => update({ page: value > 1 ? String(value) : '' }, false),
    clearFilters: () => update(Object.fromEntries(Object.keys(EMPTY_FILTERS).map((k) => [k, '']))),
    activeFilterCount: (['pod', 'status', 'role', 'brand'] as const).filter((k) => filters[k]).length + (filters.q ? 1 : 0),
  }
}
