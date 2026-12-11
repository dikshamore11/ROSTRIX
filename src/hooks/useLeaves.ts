import { useSyncExternalStore } from 'react'
import { leaveService } from '@/services/leaveService'
import { leaveTypeService } from '@/services/leaveTypeService'
import type { LeaveRequest, LeaveTypeConfig } from '@/types/domain'

/** Live leave requests; re-renders on any change (approval, new request, other tab). */
export function useLeaves(): LeaveRequest[] {
  return useSyncExternalStore(leaveService.subscribe, leaveService.list)
}

/** Live leave-type configuration. */
export function useLeaveTypes(): LeaveTypeConfig[] {
  return useSyncExternalStore(leaveTypeService.subscribe, leaveTypeService.list)
}
