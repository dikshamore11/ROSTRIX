/**
 * Reference data lookups: pods, brands, processes and public holidays.
 * Pods, brands and processes read from their live stores, so lookups always
 * reflect the latest edits. Components that must re-render on change
 * should subscribe via `useBrands()` / `useProcesses()`.
 */
import type { Brand, Employee, Pod, Process, PublicHoliday } from '@/types/domain'
import { brandService } from './brandService'
import { PUBLIC_HOLIDAYS } from './demo/demoData'
import { podService } from './podService'
import { processService } from './processService'

const holidayByDate = new Map(PUBLIC_HOLIDAYS.map((h) => [h.date, h]))

export const getPods = (): Pod[] => podService.list()
export const getBrands = (): Brand[] => brandService.list()
export const getProcesses = (): Process[] => processService.list()
export const getPublicHolidays = (): PublicHoliday[] => PUBLIC_HOLIDAYS

export const findPod = (id: string) => podService.getById(id)
export const findBrand = (id: string) => brandService.getById(id)
export const findProcess = (id: string) => processService.getById(id)
export const findHoliday = (isoDate: string) => holidayByDate.get(isoDate)

/**
 * The current lead of a pod: the pod's assigned lead while they are still a
 * non-inactive member of it, otherwise any active Pod Lead in that pod.
 */
export function resolvePodLead(podId: string, employees: Employee[]): Employee | undefined {
  const leadId = findPod(podId)?.leadId
  const assigned = employees.find((e) => e.id === leadId && e.podId === podId && e.status !== 'inactive')
  return assigned ?? employees.find((e) => e.podId === podId && e.designation === 'Pod Lead' && e.status !== 'inactive')
}
