/** Demo pods and their activity history. */
import type { Pod, PodActivity } from '@/types/domain'

const daysAgo = (d: number, hour = 10) => {
  const date = new Date()
  date.setDate(date.getDate() - d)
  date.setHours(hour, 15, 0, 0)
  return date.toISOString()
}

export function buildPodSeed(): Pod[] {
  const pod = (p: Omit<Pod, 'status' | 'createdAt' | 'updatedAt'>, created: string): Pod => ({ ...p, status: 'active', createdAt: created, updatedAt: daysAgo(12) })
  return [
    pod(
      { id: 'pod-aurora', code: 'POD-AUR', name: 'Aurora', description: 'Beauty, beverage and baby-care brands with a heavy customer-support load.', leadId: 'EMP-1001', color: '#6366f1', processIds: ['proc-cs', 'proc-acc', 'proc-retention', 'proc-ndr', 'proc-returns'] },
      '2019-06-17T09:00:00.000Z',
    ),
    pod(
      { id: 'pod-zenith', code: 'POD-ZEN', name: 'Zenith', description: 'Wellness, pet-care and food brands; strongest on retention programmes.', leadId: 'EMP-1018', color: '#0ea5e9', processIds: ['proc-cs', 'proc-acc', 'proc-retention', 'proc-ndr'] },
      '2019-02-11T09:00:00.000Z',
    ),
    pod(
      { id: 'pod-nova', code: 'POD-NOV', name: 'Nova', description: 'Fashion, home and jewellery brands with high order volumes.', leadId: 'EMP-1010', color: '#8b5cf6', processIds: ['proc-cs', 'proc-acc', 'proc-retention', 'proc-ndr', 'proc-returns'] },
      '2018-10-01T09:00:00.000Z',
    ),
    pod(
      { id: 'pod-vertex', code: 'POD-VTX', name: 'Vertex', description: 'Electronics, footwear and haircare brands; handles returns-heavy categories.', leadId: 'EMP-1026', color: '#14b8a6', processIds: ['proc-cs', 'proc-acc', 'proc-ndr', 'proc-returns'] },
      '2018-07-16T09:00:00.000Z',
    ),
  ]
}

export function buildPodActivitySeed(): PodActivity[] {
  const entries: Array<Omit<PodActivity, 'id'>> = [
    { podId: 'pod-aurora', type: 'brand_in', title: 'Bloomkin Baby allocated to Aurora', at: daysAgo(40) },
    { podId: 'pod-aurora', type: 'member_in', title: 'Kavya Menon joined Aurora', detail: 'New trainee · Customer Support', at: daysAgo(6, 11) },
    { podId: 'pod-nova', type: 'updated', title: 'Pod details updated', detail: 'Description refreshed for peak season', at: daysAgo(12) },
    { podId: 'pod-nova', type: 'member_in', title: 'Riya Kapoor joined Nova', at: daysAgo(330) },
    { podId: 'pod-zenith', type: 'member_in', title: 'Aditi Banerjee joined Zenith', detail: 'New trainee · Retention', at: daysAgo(13, 12) },
    { podId: 'pod-zenith', type: 'brand_in', title: 'Crumbwell Snacks allocated to Zenith', at: daysAgo(90) },
    { podId: 'pod-vertex', type: 'brand_in', title: 'Mirelle Haircare allocated to Vertex', detail: 'Brand onboarding', at: daysAgo(9) },
    { podId: 'pod-vertex', type: 'updated', title: 'Supported processes updated', detail: 'Returns & Exchanges added', at: daysAgo(25) },
  ]
  return entries.map((e, i) => ({ ...e, id: `PA-${1000 + i}` })).sort((a, b) => b.at.localeCompare(a.at))
}
