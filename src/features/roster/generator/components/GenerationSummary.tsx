import {
  CircleCheck,
  Gauge,
  GitCompareArrows,
  Scale,
  ShieldAlert,
  Target,
  TriangleExclamationPoint,
  UserRoundX,
  UsersRound,
  Workflow,
  Zap,
  type LucideIcon,
} from 'lucide-react'
import { COVERAGE_TARGET } from '@/lib/brands'
import type { DraftAnalysis } from '@/services/rosterInsights'
import type { RosterDraft } from '@/services/rosterDraftService'
import { cn } from '@/utils/cn'

interface Props {
  draft: RosterDraft
  analysis: DraftAnalysis
  /** Unsaved edits in the preview. */
  unsavedChanges: number
}

type Tone = 'success' | 'warning' | 'danger' | 'info' | 'neutral'

const TONE: Record<Tone, string> = {
  success: 'bg-success/10 text-success',
  warning: 'bg-warning/10 text-amber-600',
  danger: 'bg-danger/10 text-danger',
  info: 'bg-info/10 text-info',
  neutral: 'bg-slate-100 text-slate-600',
}

function Tile({ icon: Icon, label, value, hint, tone }: { icon: LucideIcon; label: string; value: string | number; hint: string; tone: Tone }) {
  return (
    <div className="flex min-w-0 items-start gap-3 rounded-xl border border-border bg-surface p-3.5">
      <span className={cn('grid size-9 shrink-0 place-items-center rounded-lg', TONE[tone])}>
        <Icon className="size-4.5" aria-hidden="true" />
      </span>
      <div className="min-w-0">
        <p className="truncate text-xs text-muted">{label}</p>
        <p className="text-xl font-semibold tabular-nums">{value}</p>
        <p className="text-[11px] leading-snug text-muted">{hint}</p>
      </div>
    </div>
  )
}

/** Generation summary: headline metrics, optimisation status and quality indicators. */
export function GenerationSummary({ draft, analysis, unsavedChanges }: Props) {
  const { metrics } = analysis
  const { stats } = draft
  const edited = draft.editCount > 0 || unsavedChanges > 0
  const generatedCoverage = stats.required ? Math.round((stats.filled / stats.required) * 1000) / 10 : 100
  const coverage = metrics.coverage ?? 100

  const status = edited
    ? {
        tone: 'info' as Tone,
        label: 'Manually adjusted',
        text: `${draft.editCount + unsavedChanges} manual change${draft.editCount + unsavedChanges === 1 ? '' : 's'} on top of the generated roster (generated coverage ${generatedCoverage}%, now ${coverage}%).`,
      }
    : stats.status === 'optimal'
      ? { tone: 'success' as Tone, label: 'Optimal', text: 'Every required position is filled while respecting all hard constraints.' }
      : {
          tone: 'warning' as Tone,
          label: 'Best feasible',
          text: `Maximum coverage achievable: the augmenting-path search proved no reassignment can fill the remaining ${stats.shortfall} position${stats.shortfall === 1 ? '' : 's'} with current mappings, leave and weekly offs.`,
        }

  return (
    <section className="card p-4 sm:p-5" aria-labelledby="generation-summary-title">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="generation-summary-title" className="font-semibold">
            Generation summary
          </h2>
          <p className="text-xs text-muted">Live — recalculated from the draft, including your edits and the latest leave and mapping data.</p>
        </div>
        <div className={cn('flex max-w-xl items-start gap-2 rounded-xl px-3 py-2 text-xs', TONE[status.tone])}>
          {status.tone === 'success' ? <CircleCheck className="mt-0.5 size-4 shrink-0" /> : <Target className="mt-0.5 size-4 shrink-0" />}
          <p>
            <span className="font-semibold">Optimisation status: {status.label}.</span> <span className="text-foreground/80">{status.text}</span>
          </p>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6">
        <Tile
          icon={UsersRound}
          label="Employees scheduled"
          value={metrics.employeesScheduled}
          hint={`of ${metrics.candidates} eligible in scope`}
          tone="info"
        />
        <Tile
          icon={Workflow}
          label="Total assignments"
          value={metrics.assignments}
          hint={`${stats.generated} generated · ${stats.lockedKept} locked kept`}
          tone="neutral"
        />
        <Tile
          icon={Gauge}
          label="Staffing coverage"
          value={`${coverage}%`}
          hint={
            metrics.overall.required !== metrics.required
              ? `${metrics.filled}/${metrics.required} in scope · whole month ${metrics.overall.coverage ?? 100}% (${metrics.overall.filled}/${metrics.overall.required})`
              : `${metrics.filled}/${metrics.required} positions · target ${COVERAGE_TARGET}%`
          }
          tone={coverage >= COVERAGE_TARGET ? 'success' : coverage >= 80 ? 'warning' : 'danger'}
        />
        <Tile
          icon={TriangleExclamationPoint}
          label="Understaffed processes"
          value={metrics.understaffedProcesses}
          hint={
            metrics.understaffedProcesses
              ? `${metrics.shortage} open positions · ${metrics.uncoveredDays} uncovered day${metrics.uncoveredDays === 1 ? '' : 's'}`
              : 'All minimums met'
          }
          tone={metrics.understaffedProcesses ? 'warning' : 'success'}
        />
        <Tile
          icon={UserRoundX}
          label="Unassigned employees"
          value={metrics.unassignableEmployees}
          hint={`can’t be assigned · ${metrics.idleEmployees} with ${metrics.idleDays} idle day${metrics.idleDays === 1 ? '' : 's'}`}
          tone={metrics.unassignableEmployees ? 'warning' : 'neutral'}
        />
        <Tile
          icon={ShieldAlert}
          label="Detected conflicts"
          value={metrics.conflicts}
          hint={metrics.conflicts ? 'Breaks a hard rule — review the Issues tab' : 'No rule violations'}
          tone={metrics.conflicts ? 'danger' : 'success'}
        />
      </div>

      <dl className="mt-4 grid gap-3 border-t border-border pt-4 text-xs sm:grid-cols-2 xl:grid-cols-4">
        <div className="flex gap-2">
          <Scale className="mt-0.5 size-4 shrink-0 text-brand-600" aria-hidden="true" />
          <div>
            <dt className="font-semibold">Workload balance</dt>
            <dd className="text-muted">
              {metrics.workload.min}–{metrics.workload.max} shifts per person · avg {metrics.workload.average} · σ {metrics.workload.stdDev}
            </dd>
          </div>
        </div>
        <div className="flex gap-2">
          <Workflow className="mt-0.5 size-4 shrink-0 text-brand-600" aria-hidden="true" />
          <div>
            <dt className="font-semibold">Continuity</dt>
            <dd className="text-muted">
              {metrics.brandSwitches} brand switch{metrics.brandSwitches === 1 ? '' : 'es'} between consecutive shifts
            </dd>
          </div>
        </div>
        <div className="flex gap-2">
          <GitCompareArrows className="mt-0.5 size-4 shrink-0 text-brand-600" aria-hidden="true" />
          <div>
            <dt className="font-semibold">Versus published roster</dt>
            <dd className="text-muted">
              {metrics.changes.kept} kept · {metrics.changes.changed} changed · {metrics.changes.added} added · {metrics.changes.removed} removed
            </dd>
          </div>
        </div>
        <div className="flex gap-2">
          <Zap className="mt-0.5 size-4 shrink-0 text-brand-600" aria-hidden="true" />
          <div>
            <dt className="font-semibold">Engine</dt>
            <dd className="text-muted">
              {stats.augmentations} augmenting reassignment{stats.augmentations === 1 ? '' : 's'}
              {stats.brandMinimumAssignments ? ` · ${stats.brandMinimumAssignments} for brand minimums` : ''}
              {stats.bufferAssignments ? ` · ${stats.bufferAssignments} buffer` : ''} · {stats.removed.length} invalid dropped · {stats.durationMs} ms
            </dd>
          </div>
        </div>
      </dl>
    </section>
  )
}
