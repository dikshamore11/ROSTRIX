/**
 * Organisation settings (prototype, persisted to localStorage).
 *
 * Settings take effect app-wide as soon as they are saved:
 *   • profile        → user menu, greeting, "decided by" / "saved by" on records
 *   • notifications  → which notifications the bell shows
 *   • appearance     → accent colour (brand palette hue) and reduced motion
 *   • roster         → coverage target, shift timings, generator defaults,
 *                      default working days (new brands) and weekly offs (new employees)
 *   • organisation   → report headers and exported files
 */
import { DEFAULT_COVERAGE_TARGET, setCoverageTarget } from '@/lib/brands'
import { setCurrentApprover } from '@/lib/leaves'
import { DEFAULT_SHIFT_HOURS, SHIFT_IDS, setShiftHours } from '@/lib/workforce'
import type { HolidayPolicy, ShiftId, Weekday } from '@/types/domain'
import { createPersistentStore } from './persistentStore'

/* ---------------------------------- Types --------------------------------- */

export type AccentId = 'violet' | 'lavender' | 'sky' | 'mint' | 'rose'
export type NotificationCategory = 'coverage' | 'leave' | 'roster' | 'system'
export type LandingPage = '/' | '/roster' | '/leaves' | '/analytics' | '/reports'

export const LANDING_PAGES: ReadonlyArray<{ value: LandingPage; label: string }> = [
  { value: '/', label: 'Overview dashboard' },
  { value: '/roster', label: 'Monthly roster' },
  { value: '/leaves', label: 'Leave management' },
  { value: '/analytics', label: 'Analytics' },
  { value: '/reports', label: 'Reports' },
]

export interface OrganisationSettings {
  name: string
  legalName: string
  industry: string
  email: string
  phone: string
  website: string
  address: string
  timezone: string
  currency: string
}

export interface ProfileSettings {
  name: string
  email: string
  phone: string
  jobTitle: string
  /** Page opened when ROSTRIX starts at the root URL. */
  landingPage: LandingPage
}

export interface NotificationSettings {
  /** Pause everything (no badge, empty bell). */
  paused: boolean
  categories: Record<NotificationCategory, boolean>
  /** Digest preference. Sending needs a configured email function — see emailService.emailDeliveryStatus(). */
  emailDigest: 'off' | 'daily' | 'weekly'
}

export interface AppearanceSettings {
  accent: AccentId
  reduceMotion: boolean
}

export interface RosterSettings {
  coverageTarget: number
  /** `HH:MM–HH:MM` per shift (overnight shifts end the next day). */
  shiftHours: Record<ShiftId, string>
  /** Operating days pre-selected for new brands. */
  workingDays: Weekday[]
  holidayPolicy: HolidayPolicy
  /** Weekly off pre-selected for new employees. */
  defaultWeeklyOff: Weekday[]
  /** Generator options pre-selected on the Roster Generator. */
  keepManual: boolean
  allowCrossPod: boolean
  useSpareCapacity: boolean
}

export interface AppSettings {
  organisation: OrganisationSettings
  profile: ProfileSettings
  notifications: NotificationSettings
  appearance: AppearanceSettings
  roster: RosterSettings
  updatedAt: string | null
}

/* -------------------------------- Defaults -------------------------------- */

export const DEFAULT_SETTINGS: AppSettings = {
  organisation: {
    name: 'Northwind Commerce Ops',
    legalName: 'Northwind Commerce Operations Pvt. Ltd.',
    industry: 'D2C e-commerce support',
    email: 'ops@northwind.example',
    phone: '+91 80 4000 1200',
    website: 'https://northwind.example',
    address: '4th Floor, Prestige Tech Park, Bengaluru 560103',
    timezone: 'Asia/Kolkata',
    currency: 'INR',
  },
  profile: {
    name: 'Operations Manager',
    email: 'ops.manager@rostrix.app',
    phone: '+91 98450 12345',
    jobTitle: 'Administrator',
    landingPage: '/',
  },
  notifications: {
    paused: false,
    categories: { coverage: true, leave: true, roster: true, system: true },
    emailDigest: 'weekly',
  },
  appearance: { accent: 'violet', reduceMotion: false },
  roster: {
    coverageTarget: DEFAULT_COVERAGE_TARGET,
    shiftHours: { ...DEFAULT_SHIFT_HOURS },
    workingDays: ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'],
    holidayPolicy: 'closed',
    defaultWeeklyOff: ['sun'],
    keepManual: true,
    allowCrossPod: true,
    useSpareCapacity: false,
  },
  updatedAt: null,
}

export const ACCENTS: Record<AccentId, { label: string; hue: number; swatch: string }> = {
  violet: { label: 'Indigo violet', hue: 277, swatch: '#6366f1' },
  lavender: { label: 'Lavender', hue: 300, swatch: '#a855f7' },
  sky: { label: 'Sky blue', hue: 240, swatch: '#0ea5e9' },
  mint: { label: 'Mint green', hue: 170, swatch: '#14b8a6' },
  rose: { label: 'Blush pink', hue: 355, swatch: '#ec4899' },
}

export const NOTIFICATION_CATEGORIES: Record<NotificationCategory, { label: string; description: string }> = {
  coverage: { label: 'Coverage alerts', description: 'Brands or processes falling below the coverage target.' },
  leave: { label: 'Leave requests', description: 'New requests and decisions in Leave Management.' },
  roster: { label: 'Roster updates', description: 'Published rosters and generator results.' },
  system: { label: 'System & workforce', description: 'Directory changes, imports and other updates.' },
}

/* ------------------------------- Validation ------------------------------- */

const WEEKDAY_IDS: Weekday[] = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']
const HHMM = /^([01]\d|2[0-3]):([0-5]\d)$/
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
const PHONE = /^\+?[\d\s()-]{7,20}$/
const URL_RE = /^https?:\/\/[^\s.]+\.[^\s]{2,}$/

const minutes = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number)
  return h * 60 + m
}

/** Splits `HH:MM–HH:MM` (en dash) into start/end. */
export const splitHours = (hours: string): [string, string] => {
  const [start = '', end = ''] = hours.split('–')
  return [start, end]
}

/** Shift length in hours (overnight shifts wrap past midnight). */
export function shiftLength(start: string, end: string): number {
  const d = minutes(end) - minutes(start)
  return (d <= 0 ? d + 1440 : d) / 60
}

export type SettingsErrors = Partial<Record<string, string>>

/** Field errors keyed `section.field` (empty object = valid). */
export function validateSettings(s: AppSettings): SettingsErrors {
  const e: SettingsErrors = {}
  const required = (key: string, value: string, label: string, max = 120) => {
    if (!value.trim()) e[key] = `${label} is required.`
    else if (value.trim().length > max) e[key] = `${label} must be ${max} characters or fewer.`
  }
  required('organisation.name', s.organisation.name, 'Organisation name', 80)
  required('organisation.legalName', s.organisation.legalName, 'Legal name')
  if (!EMAIL.test(s.organisation.email.trim())) e['organisation.email'] = 'Enter a valid email address.'
  if (s.organisation.phone.trim() && !PHONE.test(s.organisation.phone.trim())) e['organisation.phone'] = 'Enter a valid phone number.'
  if (s.organisation.website.trim() && !URL_RE.test(s.organisation.website.trim())) e['organisation.website'] = 'Enter a full URL starting with http:// or https://.'
  if (s.organisation.address.length > 200) e['organisation.address'] = 'Address must be 200 characters or fewer.'

  required('profile.name', s.profile.name, 'Full name', 60)
  if (!EMAIL.test(s.profile.email.trim())) e['profile.email'] = 'Enter a valid email address.'
  if (s.profile.phone.trim() && !PHONE.test(s.profile.phone.trim())) e['profile.phone'] = 'Enter a valid phone number.'
  required('profile.jobTitle', s.profile.jobTitle, 'Job title', 60)

  const t = s.roster.coverageTarget
  if (!Number.isFinite(t) || !Number.isInteger(t) || t < 50 || t > 100) e['roster.coverageTarget'] = 'Use a whole number between 50 and 100.'
  for (const id of SHIFT_IDS) {
    const [start, end] = splitHours(s.roster.shiftHours[id] ?? '')
    if (!HHMM.test(start) || !HHMM.test(end)) e[`roster.shift.${id}`] = 'Use 24-hour times, e.g. 09:00.'
    else if (start === end) e[`roster.shift.${id}`] = 'Start and end can’t be the same.'
    else {
      const length = shiftLength(start, end)
      if (length < 4 || length > 12) e[`roster.shift.${id}`] = `Shifts must last 4–12 hours (this one is ${length.toFixed(1).replace(/\.0$/, '')} h).`
    }
  }
  if (s.roster.workingDays.length === 0) e['roster.workingDays'] = 'Choose at least one working day.'
  if (s.roster.defaultWeeklyOff.length === 0) e['roster.defaultWeeklyOff'] = 'Choose at least one weekly off day.'
  else if (s.roster.defaultWeeklyOff.length > 2) e['roster.defaultWeeklyOff'] = 'A maximum of 2 weekly off days is allowed.'
  return e
}

/** Structural check for stored data (field-level problems are repaired by `upgrade`). */
function isSettings(value: unknown): value is AppSettings {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const v = value as Partial<AppSettings>
  return ['organisation', 'profile', 'notifications', 'appearance', 'roster'].every((k) => {
    const section = v[k as keyof AppSettings]
    return !!section && typeof section === 'object' && !Array.isArray(section)
  })
}

/** Back-fills fields added later and drops invalid values (keeps whatever is still valid). */
function upgrade(stored: AppSettings): AppSettings {
  const d = DEFAULT_SETTINGS
  const merged: AppSettings = {
    organisation: { ...d.organisation, ...stored.organisation },
    profile: { ...d.profile, ...stored.profile },
    notifications: {
      ...d.notifications,
      ...stored.notifications,
      categories: { ...d.notifications.categories, ...stored.notifications?.categories },
    },
    appearance: { ...d.appearance, ...stored.appearance },
    roster: { ...d.roster, ...stored.roster, shiftHours: { ...d.roster.shiftHours, ...stored.roster?.shiftHours } },
    updatedAt: stored.updatedAt ?? null,
  }
  if (!(merged.appearance.accent in ACCENTS)) merged.appearance.accent = d.appearance.accent
  if (!LANDING_PAGES.some((l) => l.value === merged.profile.landingPage)) merged.profile.landingPage = d.profile.landingPage
  delete (merged.profile as Partial<ProfileSettings> & { dateFormat?: unknown }).dateFormat
  merged.roster.workingDays = (merged.roster.workingDays ?? []).filter((w) => WEEKDAY_IDS.includes(w))
  merged.roster.defaultWeeklyOff = (merged.roster.defaultWeeklyOff ?? []).filter((w) => WEEKDAY_IDS.includes(w))
  // Any section that no longer validates falls back to its defaults rather than breaking the app.
  const errors = Object.keys(validateSettings(merged))
  for (const section of ['organisation', 'profile', 'roster'] as const) {
    if (errors.some((k) => k.startsWith(`${section}.`))) (merged[section] as unknown) = structuredClone(d[section])
  }
  return merged
}

/* ---------------------------------- Store --------------------------------- */

const store = createPersistentStore<AppSettings>('rostrix:settings:v1', () => structuredClone(DEFAULT_SETTINGS), isSettings, upgrade)

/** Pushes saved settings into the parts of the app that read them. */
function apply(s: AppSettings) {
  setCoverageTarget(s.roster.coverageTarget)
  setShiftHours(s.roster.shiftHours)
  setCurrentApprover(s.profile.name.trim())
  if (typeof document !== 'undefined') {
    const root = document.documentElement
    root.style.setProperty('--brand-hue', String(ACCENTS[s.appearance.accent].hue))
    root.dataset.accent = s.appearance.accent
    root.classList.toggle('reduce-motion', s.appearance.reduceMotion)
  }
}

apply(store.get())
store.subscribe(() => apply(store.get()))

export class SettingsValidationError extends Error {
  readonly errors: SettingsErrors
  constructor(errors: SettingsErrors) {
    super('Some settings need attention.')
    this.errors = errors
    this.name = 'SettingsValidationError'
  }
}

export const settingsService = {
  get: (): AppSettings => store.get(),
  subscribe: store.subscribe,

  /** Validates and saves a complete settings object. */
  save(next: AppSettings): AppSettings {
    const errors = validateSettings(next)
    if (Object.keys(errors).length) throw new SettingsValidationError(errors)
    const saved: AppSettings = {
      ...structuredClone(next),
      organisation: trimAll(next.organisation),
      profile: { ...trimAll(next.profile), landingPage: next.profile.landingPage },
      updatedAt: new Date().toISOString(),
    }
    store.set(saved)
    return saved
  },

  /** Restores one section (or everything) to the defaults. */
  resetSection(section: keyof Omit<AppSettings, 'updatedAt'> | 'all'): AppSettings {
    const current = store.get()
    const next = section === 'all' ? structuredClone(DEFAULT_SETTINGS) : { ...current, [section]: structuredClone(DEFAULT_SETTINGS[section]) }
    next.updatedAt = new Date().toISOString()
    store.set(next)
    return next
  },
}

function trimAll<T extends object>(o: T): T {
  return Object.fromEntries(Object.entries(o).map(([k, v]) => [k, typeof v === 'string' ? v.trim() : v])) as T
}

/** Initials for the avatar, e.g. "Operations Manager" → "OM". */
export const initialsOf = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('') || '?'

/** Which settings category a notification belongs to (by the page it links to). */
export function notificationCategory(path?: string): NotificationCategory {
  if (!path) return 'system'
  if (path.startsWith('/brands') || path.startsWith('/processes')) return 'coverage'
  if (path.startsWith('/leaves')) return 'leave'
  if (path.startsWith('/roster')) return 'roster'
  return 'system'
}

/* ----------------------------- Data management ----------------------------- */

const APP_PREFIX = 'rostrix:'

/** Every stored ROSTRIX key with its size in bytes (UTF-16 ≈ 2 bytes per char). */
export function storageUsage(): { keys: Array<{ key: string; bytes: number }>; total: number } {
  const keys: Array<{ key: string; bytes: number }> = []
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i)
      if (key?.startsWith(APP_PREFIX)) keys.push({ key, bytes: (localStorage.getItem(key)?.length ?? 0) * 2 })
    }
  } catch {
    /* storage unavailable */
  }
  keys.sort((a, b) => b.bytes - a.bytes)
  return { keys, total: keys.reduce((s, k) => s + k.bytes, 0) }
}

export interface BackupFile {
  app: 'rostrix'
  version: 1
  exportedAt: string
  data: Record<string, string>
}

export function createBackup(): BackupFile {
  const data: Record<string, string> = {}
  for (const { key } of storageUsage().keys) data[key] = localStorage.getItem(key) ?? ''
  return { app: 'rostrix', version: 1, exportedAt: new Date().toISOString(), data }
}

/** Parses and checks a backup file; throws a readable error when it isn't one. */
export function parseBackup(text: string): BackupFile {
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    throw new Error('This file isn’t valid JSON.')
  }
  const b = parsed as Partial<BackupFile>
  if (!b || b.app !== 'rostrix' || b.version !== 1 || !b.data || typeof b.data !== 'object') throw new Error('This isn’t a ROSTRIX backup file.')
  const entries = Object.entries(b.data)
  if (entries.length === 0) throw new Error('The backup is empty.')
  for (const [key, value] of entries) {
    if (!key.startsWith(APP_PREFIX) || typeof value !== 'string') throw new Error(`Unexpected entry “${key}” in the backup.`)
    try {
      JSON.parse(value)
    } catch {
      throw new Error(`The backup entry “${key}” is damaged.`)
    }
  }
  return b as BackupFile
}

/** Replaces all ROSTRIX data with the backup (caller reloads the app). */
export function restoreBackup(backup: BackupFile) {
  clearAppData()
  for (const [key, value] of Object.entries(backup.data)) localStorage.setItem(key, value)
}

/** Removes every ROSTRIX key; the next load re-seeds the demo data. */
export function clearAppData() {
  for (const { key } of storageUsage().keys) localStorage.removeItem(key)
}
