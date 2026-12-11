import { useSyncExternalStore } from 'react'
import { employeeService } from '@/services/employeeService'
import type { Employee } from '@/types/domain'

/** Live employee list; re-renders whenever the store changes (any tab). */
export function useEmployees(): Employee[] {
  return useSyncExternalStore(employeeService.subscribe, employeeService.list)
}

/** Live single employee (undefined if not found / deleted). */
export function useEmployee(id: string | undefined): Employee | undefined {
  const employees = useEmployees()
  return id ? employees.find((e) => e.id === id) : undefined
}
