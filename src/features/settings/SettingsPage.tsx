import { Bell, Building, CalendarCog, CircleUser, Database, LoaderCircle, Palette, RotateCcw, Save, TriangleExclamationPoint, type LucideIcon } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useBlocker, useSearchParams } from 'react-router-dom'
import { PageHeader } from '@/components/shared/PageHeader'
import { Modal } from '@/components/ui/Modal'
import { useToast } from '@/components/ui/toast-context'
import { ConfirmDialog, type ConfirmRequest } from '@/features/brands/components/ConfirmDialog'
import { useSettings } from '@/hooks/useSettings'
import { DEFAULT_SETTINGS, settingsService, SettingsValidationError, validateSettings, type AppSettings } from '@/services/settingsService'
import { cn } from '@/utils/cn'
import { formatRelativeTime } from '@/utils/date'
import { OrganisationSection, ProfileSection } from './sections/AccountSections'
import { DataSection } from './sections/DataSection'
import { AppearanceSection, NotificationsSection } from './sections/PreferenceSections'
import { RosterSection } from './sections/RosterSection'
import type { EditableSection } from './sections/shared'

type SectionId = EditableSection | 'data'

const SECTIONS: ReadonlyArray<{ id: SectionId; label: string; description: string; icon: LucideIcon }> = [
  { id: 'organisation', label: 'Organisation', description: 'Company profile', icon: Building },
  { id: 'profile', label: 'Profile', description: 'Your account', icon: CircleUser },
  { id: 'notifications', label: 'Notifications', description: 'Alerts & digest', icon: Bell },
  { id: 'appearance', label: 'Appearance', description: 'Accent colour', icon: Palette },
  { id: 'roster', label: 'Roster & scheduling', description: 'Shifts & staffing', icon: CalendarCog },
  { id: 'data', label: 'Data management', description: 'Backup & reset', icon: Database },
]

const EDITABLE: EditableSection[] = ['organisation', 'profile', 'notifications', 'appearance', 'roster']
const isSection = (v: string | null): v is SectionId => SECTIONS.some((s) => s.id === v)
const strip = (s: AppSettings) => JSON.stringify(EDITABLE.map((k) => s[k]))

export default function SettingsPage() {
  const toast = useToast()
  const saved = useSettings()
  const [params, setParams] = useSearchParams()
  const requested = params.get('section')
  const section: SectionId = isSection(requested) ? requested : 'organisation'

  const [draft, setDraft] = useState<AppSettings>(() => structuredClone(saved))
  const [showErrors, setShowErrors] = useState(false)
  const [saving, setSaving] = useState(false)
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null)

  // When settings change elsewhere (another tab, data reset) and there are no local edits, follow them.
  const [base, setBase] = useState(saved)
  const dirty = strip(draft) !== strip(saved)
  if (base !== saved) {
    setBase(saved)
    if (strip(draft) === strip(base)) setDraft(structuredClone(saved))
  }

  const errors = useMemo(() => (showErrors ? validateSettings(draft) : {}), [draft, showErrors])
  const errorSections = new Set(Object.keys(errors).map((k) => k.split('.')[0]))

  const update = <K extends EditableSection>(key: K) => (patch: Partial<AppSettings[K]>) => setDraft((d) => ({ ...d, [key]: { ...d[key], ...patch } }))

  const go = (id: SectionId) => setParams(id === 'organisation' ? {} : { section: id }, { replace: true })

  const save = () => {
    setSaving(true)
    try {
      const next = settingsService.save(draft)
      setDraft(structuredClone(next))
      setShowErrors(false)
      toast({ title: 'Settings saved', description: 'Your changes are now applied across ROSTRIX.', tone: 'success' })
    } catch (err) {
      if (err instanceof SettingsValidationError) {
        setShowErrors(true)
        const first = Object.keys(err.errors)[0]?.split('.')[0]
        if (first && isSection(first) && first !== section) go(first)
        toast({ title: 'Check the highlighted fields', description: `${Object.keys(err.errors).length} setting${Object.keys(err.errors).length === 1 ? '' : 's'} need attention.`, tone: 'error' })
      } else {
        toast({ title: 'Settings not saved', description: err instanceof Error ? err.message : 'Storage may be full.', tone: 'error' })
      }
    } finally {
      setSaving(false)
    }
  }

  const cancel = () =>
    setConfirm({
      title: 'Discard unsaved changes?',
      description: 'Your edits on this page will be lost and the saved settings restored.',
      confirmLabel: 'Discard changes',
      onConfirm: async () => {
        setDraft(structuredClone(settingsService.get()))
        setShowErrors(false)
      },
    })

  const resetSection = (key: EditableSection) => {
    setDraft((d) => ({ ...d, [key]: structuredClone(DEFAULT_SETTINGS[key]) }))
    toast({ title: 'Defaults loaded', description: 'Save to apply them, or cancel to keep your current settings.', tone: 'info' })
  }

  // Warn before leaving with unsaved changes (in-app navigation and tab close).
  const blocker = useBlocker(({ currentLocation, nextLocation }) => dirty && currentLocation.pathname !== nextLocation.pathname)
  useEffect(() => {
    if (!dirty) return
    // Lift toasts above the sticky save bar so they never cover its buttons.
    const root = document.documentElement
    root.style.setProperty('--toast-offset', window.innerWidth < 640 ? '9rem' : '6rem')
    const onUnload = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', onUnload)
    return () => {
      window.removeEventListener('beforeunload', onUnload)
      root.style.removeProperty('--toast-offset')
    }
  }, [dirty])

  const current = SECTIONS.find((s) => s.id === section)!
  const editable = section !== 'data'

  return (
    <div className="page">
      <PageHeader
        title="Settings"
        description="Manage your organisation, account, notifications, appearance, scheduling rules and data."
        actions={saved.updatedAt && <span className="text-xs text-muted">Last saved {formatRelativeTime(saved.updatedAt)}</span>}
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[15rem_minmax(0,1fr)]">
        <nav aria-label="Settings sections" className="min-w-0 lg:sticky lg:top-20 lg:self-start">
          <ul className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1 lg:flex-col lg:overflow-visible">
            {SECTIONS.map(({ id, label, description, icon: Icon }) => {
              const active = id === section
              return (
                <li key={id} className="shrink-0">
                  <button
                    type="button"
                    onClick={() => go(id)}
                    aria-current={active ? 'page' : undefined}
                    className={cn(
                      'group flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-all',
                      active ? 'bg-white shadow-card ring-1 ring-brand-100' : 'text-muted hover:bg-white/70 hover:text-foreground',
                    )}
                  >
                    <span className={cn('grid size-8 shrink-0 place-items-center rounded-lg transition-colors', active ? 'bg-brand-600 text-white' : 'bg-surface-muted group-hover:bg-brand-50 group-hover:text-brand-600')}>
                      <Icon className="size-4" aria-hidden="true" />
                    </span>
                    <span className="min-w-0">
                      <span className={cn('flex items-center gap-1.5 text-sm font-medium', active && 'text-foreground')}>
                        {label}
                        {errorSections.has(id) && <span className="size-1.5 rounded-full bg-danger" aria-label="has errors" />}
                      </span>
                      <span className="hidden text-xs text-muted lg:block">{description}</span>
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        </nav>

        <div className="min-w-0 space-y-5" key={section}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-semibold">{current.label}</h2>
            {editable && (
              <button type="button" className="btn btn-ghost h-9 text-xs" onClick={() => resetSection(section)}>
                <RotateCcw className="size-3.5" />
                Load defaults
              </button>
            )}
          </div>
          <div className="animate-fade-in">
            {section === 'organisation' && <OrganisationSection value={draft.organisation} onChange={update('organisation')} errors={errors} />}
            {section === 'profile' && <ProfileSection value={draft.profile} onChange={update('profile')} errors={errors} />}
            {section === 'notifications' && <NotificationsSection value={draft.notifications} onChange={update('notifications')} errors={errors} />}
            {section === 'appearance' && <AppearanceSection value={draft.appearance} onChange={update('appearance')} errors={errors} />}
            {section === 'roster' && <RosterSection value={draft.roster} onChange={update('roster')} errors={errors} />}
            {section === 'data' && <DataSection onConfirm={setConfirm} />}
          </div>
        </div>
      </div>

      {/* Sticky save bar — shown while there are unsaved edits. */}
      {dirty && (
        <div className="sticky bottom-4 z-30 animate-slide-up print:hidden">
          <div className="mx-auto flex max-w-3xl flex-col gap-3 rounded-2xl border border-brand-100 bg-white/95 px-4 py-3 shadow-[0_12px_40px_-12px_rgba(30,27,75,0.35)] backdrop-blur sm:flex-row sm:items-center sm:justify-between sm:px-5">
            <p className="flex min-w-0 items-center gap-2 text-sm">
              <span className="size-2 shrink-0 animate-pulse rounded-full bg-amber-500" aria-hidden="true" />
              <span className="truncate">You have unsaved changes</span>
            </p>
            <div className="flex shrink-0 gap-2">
              <button type="button" className="btn btn-secondary flex-1 sm:flex-none" onClick={cancel} disabled={saving}>
                Cancel
              </button>
              <button type="button" className="btn btn-primary flex-1 bg-linear-to-r from-brand-600 to-violet-600 sm:flex-none" onClick={save} disabled={saving}>
                {saving ? <LoaderCircle className="size-4 animate-spin" /> : <Save className="size-4" />}
                Save changes
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog request={confirm} onClose={() => setConfirm(null)} />

      <Modal
        open={blocker.state === 'blocked'}
        onClose={() => blocker.reset?.()}
        title="Leave without saving?"
        description="You have unsaved settings. If you leave now, your changes will be lost."
        icon={
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-amber-100 text-amber-600">
            <TriangleExclamationPoint className="size-5" />
          </span>
        }
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => blocker.reset?.()}>
              Stay on page
            </button>
            <button
              type="button"
              className="btn btn-danger"
              onClick={() => {
                setDraft(structuredClone(settingsService.get()))
                blocker.proceed?.()
              }}
            >
              Leave without saving
            </button>
          </>
        }
      >
        <p className="text-sm text-muted">Use “Save changes” at the bottom of the page to keep them.</p>
      </Modal>
    </div>
  )
}
