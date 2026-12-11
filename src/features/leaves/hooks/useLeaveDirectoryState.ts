import { useCallback, useMemo } from 'react'
import { useSearchParams } from 'react-router-dom'
import { LEAVE_STATUSES } from '@/lib/leaves'
import type { ApprovalStatus } from '@/types/domain'
import { DEFAULT_LEAVE_SORT, EMPTY_LEAVE_FILTERS, isSortKey, LEAVE_PERIOD_OPTIONS, type LeaveFilters, type LeavePeriod, type LeaveSortKey } from '../model'

export type LeaveTab = 'requests' | 'calendar' | 'availability' | 'types'
export const LEAVE_TABS: LeaveTab[] = ['requests', 'calendar', 'availability', 'types']

/** Leave page tab, filters, sort and page — all in the URL so views are shareable. */
export function useLeaveDirectoryState() {
  const [params, setParams] = useSearchParams()

  const filters: LeaveFilters = useMemo(() => {
    const status = params.get('status')
    const period = params.get('period')
    return {
      q: params.get('q') ?? '',
      status: status && (LEAVE_STATUSES as string[]).includes(status) ? (status as ApprovalStatus) : '',
      type: params.get('type') ?? '',
      pod: params.get('pod') ?? '',
      employee: params.get('employee') ?? '',
      period: LEAVE_PERIOD_OPTIONS.some((o) => o.value === period) ? (period as LeavePeriod) : '',
    }
  }, [params])

  const sortParam = params.get('sort')
  const sort: LeaveSortKey = isSortKey(sortParam) ? sortParam : DEFAULT_LEAVE_SORT
  const tabParam = params.get('tab')
  const tab: LeaveTab = LEAVE_TABS.includes(tabParam as LeaveTab) ? (tabParam as LeaveTab) : 'requests'
  const page = Math.max(1, Number(params.get('page')) || 1)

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

  const keys = Object.keys(EMPTY_LEAVE_FILTERS) as Array<keyof LeaveFilters>
  return {
    filters,
    sort,
    tab,
    page,
    params,
    update,
    setTab: (t: LeaveTab) => update({ tab: t === 'requests' ? '' : t, page: '' }),
    setFilter: (key: keyof LeaveFilters, value: string) => update({ [key]: value, page: '' }),
    setSort: (value: LeaveSortKey) => update({ sort: value === DEFAULT_LEAVE_SORT ? '' : value, page: '' }),
    setPage: (p: number) => update({ page: p > 1 ? String(p) : '' }),
    clearFilters: () => update({ ...Object.fromEntries(keys.map((k) => [k, ''])), page: '' }),
    activeFilterCount: keys.filter((k) => filters[k]).length,
  }
}
