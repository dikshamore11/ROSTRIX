/** Pod form values, conversion and client-side validation. */
import { POD_CODE_RE } from '@/lib/pods'
import type { Pod, PodInput, PodStatus } from '@/types/domain'

export interface PodFormValues {
  name: string
  code: string
  description: string
  status: PodStatus
  color: string
  leadId: string
  /** Employees joining the pod (current members are implied). */
  memberIds: string[]
  /** Brands moving to the pod (current brands are implied). */
  brandIds: string[]
  processIds: string[]
}

export type PodFormErrors = Partial<Record<keyof PodFormValues, string>>

export const emptyPodValues = (color: string): PodFormValues => ({ name: '', code: '', description: '', status: 'active', color, leadId: '', memberIds: [], brandIds: [], processIds: [] })

export const podValuesFrom = (p: Pod, leadId: string | undefined): PodFormValues => ({
  name: p.name,
  code: p.code,
  description: p.description,
  status: p.status,
  color: p.color,
  leadId: leadId ?? '',
  memberIds: [],
  brandIds: [],
  processIds: p.processIds,
})

export const toPodInput = (v: PodFormValues): PodInput => ({
  name: v.name,
  code: v.code,
  description: v.description,
  status: v.status,
  color: v.color,
  leadId: v.leadId || null,
  processIds: v.processIds,
})

/** Suggests POD-XXX from a name. */
export const suggestPodCode = (name: string) => {
  const letters = name.toUpperCase().replace(/[^A-Z0-9]/g, '')
  return letters.length >= 2 ? `POD-${letters.slice(0, 3)}` : ''
}

interface Context {
  isNameTaken: (name: string) => boolean
  isCodeTaken: (code: string) => boolean
  leadBlocker: (employeeId: string) => string | null
  /** Members or brands being added, or a lead change. */
  hasAdditions: boolean
}

export function validatePod(v: PodFormValues, ctx: Context): PodFormErrors {
  const e: PodFormErrors = {}
  const name = v.name.trim()
  const code = v.code.trim().toUpperCase()
  if (!name) e.name = 'Pod name is required.'
  else if (name.length < 2) e.name = 'Use at least 2 characters.'
  else if (name.length > 40) e.name = 'Keep it under 40 characters.'
  else if (ctx.isNameTaken(name)) e.name = `A pod named “${name}” already exists.`
  if (!code) e.code = 'Pod ID is required.'
  else if (!POD_CODE_RE.test(code)) e.code = 'Use POD- followed by 2–6 letters or digits, e.g. POD-AUR.'
  else if (ctx.isCodeTaken(code)) e.code = `${code} is already used by another pod.`
  if (v.description.trim().length > 280) e.description = 'Keep the description under 280 characters.'
  if (!v.leadId) e.leadId = 'Select a pod lead.'
  else {
    const blocker = ctx.leadBlocker(v.leadId)
    if (blocker) e.leadId = blocker
  }
  if (v.status === 'inactive' && ctx.hasAdditions) e.status = 'Inactive pods can’t take new members, brands or a new lead.'
  return e
}
