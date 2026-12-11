/** Pod vocabularies: statuses, ID format and colours. */
import type { BadgeTone } from '@/components/ui/Badge'
import type { PodStatus } from '@/types/domain'

export const POD_STATUS: Record<PodStatus, { label: string; tone: BadgeTone; description: string }> = {
  active: { label: 'Active', tone: 'success', description: 'Takes new members and brands.' },
  inactive: { label: 'Inactive', tone: 'neutral', description: 'Kept for reference; not offered when assigning people or brands.' },
}
export const POD_STATUSES = Object.keys(POD_STATUS) as PodStatus[]

/** POD- followed by 2–6 uppercase letters/digits, e.g. POD-AUR. */
export const POD_CODE_RE = /^POD-[A-Z0-9]{2,6}$/

export const POD_COLORS = ['#6366f1', '#8b5cf6', '#0ea5e9', '#14b8a6', '#f59e0b', '#ec4899', '#10b981', '#ef4444', '#f97316', '#84cc16']

export const podInitials = (name: string) => name.trim().slice(0, 2).toUpperCase() || 'P'
