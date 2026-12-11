/** Leave vocabularies: approval statuses, type codes and colours. */
import type { BadgeTone } from '@/components/ui/Badge'
import type { ApprovalStatus } from '@/types/domain'

export const LEAVE_STATUS: Record<ApprovalStatus, { label: string; tone: BadgeTone; description: string }> = {
  pending: { label: 'Pending', tone: 'warning', description: 'Awaiting a decision. Does not affect availability.' },
  approved: { label: 'Approved', tone: 'success', description: 'Counts as leave in rosters, coverage and availability.' },
  rejected: { label: 'Rejected', tone: 'danger', description: 'Declined. Does not affect availability.' },
}
export const LEAVE_STATUSES = Object.keys(LEAVE_STATUS) as ApprovalStatus[]

/** 2–4 uppercase letters, e.g. CL. */
export const LEAVE_CODE_RE = /^[A-Z]{2,4}$/

export const LEAVE_TYPE_COLORS = ['#6366f1', '#ef4444', '#10b981', '#f59e0b', '#64748b', '#0ea5e9', '#a855f7', '#ec4899', '#14b8a6', '#f97316']

/** Furthest ahead a request may end. */
export const MAX_LEAVE_HORIZON_DAYS = 365
/** Longest calendar span of one request. */
export const MAX_LEAVE_SPAN_DAYS = 60

/** Who records decisions in this single-user prototype. */
/** Name recorded on leave decisions and saved rosters (live binding — the user profile in Settings). */
export let CURRENT_APPROVER = 'Operations Manager'
export function setCurrentApprover(name: string) {
  CURRENT_APPROVER = name
}
