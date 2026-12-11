/** Process vocabularies: categories, statuses, priorities and code format. */
import type { BadgeTone } from '@/components/ui/Badge'
import type { ProcessCategory, ProcessPriority, ProcessStatus } from '@/types/domain'

export const PROCESS_CATEGORY: Record<ProcessCategory, { label: string }> = {
  customer_care: { label: 'Customer care' },
  sales: { label: 'Sales & conversion' },
  retention: { label: 'Retention & loyalty' },
  logistics: { label: 'Logistics & fulfilment' },
  operations: { label: 'Back-office operations' },
  other: { label: 'Other' },
}
export const PROCESS_CATEGORIES = Object.keys(PROCESS_CATEGORY) as ProcessCategory[]

export const PROCESS_STATUS: Record<ProcessStatus, { label: string; tone: BadgeTone; description: string }> = {
  active: { label: 'Active', tone: 'success', description: 'Staffing requirements apply on every brand running it.' },
  inactive: { label: 'Inactive', tone: 'neutral', description: 'Links and assignments are kept, but no staffing is required.' },
}
export const PROCESS_STATUSES = Object.keys(PROCESS_STATUS) as ProcessStatus[]

export const PROCESS_PRIORITY: Record<ProcessPriority, { label: string; tone: BadgeTone; rank: number }> = {
  critical: { label: 'Critical', tone: 'danger', rank: 0 },
  high: { label: 'High', tone: 'warning', rank: 1 },
  medium: { label: 'Medium', tone: 'info', rank: 2 },
  low: { label: 'Low', tone: 'neutral', rank: 3 },
}
export const PROCESS_PRIORITIES = Object.keys(PROCESS_PRIORITY) as ProcessPriority[]

/** 2–6 characters, starts with a letter, uppercase letters/digits only. */
export const PROCESS_CODE_RE = /^[A-Z][A-Z0-9]{1,5}$/

export const PROCESS_COLORS = ['#6366f1', '#f59e0b', '#10b981', '#ef4444', '#0ea5e9', '#a855f7', '#14b8a6', '#f43f5e', '#84cc16', '#f97316']

export const MAX_PROCESS_STAFF = 25
