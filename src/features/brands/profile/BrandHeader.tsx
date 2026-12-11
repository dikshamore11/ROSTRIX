import { CalendarClock, CalendarDays, Hash, PencilLine, ShieldCheck, Trash2, UserPlus, Users } from 'lucide-react'
import { coverageTone, describeSchedule, HOLIDAY_POLICY } from '@/lib/brands'
import { findPod } from '@/services/catalogService'
import type { BrandCoverage } from '@/services/coverageService'
import type { Brand } from '@/types/domain'
import { parseIsoDate } from '@/utils/date'
import { BrandLogo } from '../components/BrandLogo'
import { BrandStatusBadge } from '../components/BrandStatusBadge'

interface Props {
  brand: Brand
  coverage: BrandCoverage
  onAssign: () => void
  onEdit: () => void
  onDelete: () => void
}

export function BrandHeader({ brand, coverage, onAssign, onEdit, onDelete }: Props) {
  const pod = findPod(brand.podId)
  return (
    <section className="card overflow-hidden">
      <div
        className="h-24 sm:h-28"
        style={{ backgroundImage: `linear-gradient(110deg, ${brand.color}e6, ${brand.color}99 45%, #8b5cf6aa 75%, #38bdf888)` }}
        aria-hidden="true"
      />
      <div className="px-5 pb-5 sm:px-6">
        <div className="-mt-10 flex flex-col gap-4 sm:-mt-12 sm:flex-row sm:items-start">
          <BrandLogo brand={brand} size="xl" className="ring-4 ring-surface" />
          <div className="min-w-0 flex-1 sm:pt-14">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="truncate text-xl font-semibold sm:text-2xl">{brand.name}</h1>
              <BrandStatusBadge status={brand.status} />
            </div>
            <p className="mt-0.5 text-sm text-muted">
              {brand.industry}
              {pod && (
                <>
                  {' · '}
                  <span className="inline-flex items-center gap-1.5">
                    <span className="size-2 rounded-full" style={{ backgroundColor: pod.color }} aria-hidden="true" />
                    Pod {pod.name}
                  </span>
                </>
              )}
            </p>
          </div>
          <div className="flex flex-wrap gap-2 sm:pt-14">
            <button type="button" className="btn btn-primary h-10 rounded-xl" onClick={onAssign}>
              <UserPlus className="size-4" />
              Assign employees
            </button>
            <button type="button" className="btn btn-secondary h-10 rounded-xl" onClick={onEdit}>
              <PencilLine className="size-4" />
              Edit
            </button>
            <button type="button" className="btn h-10 rounded-xl border border-danger/30 bg-surface text-danger hover:bg-danger/10" onClick={onDelete}>
              <Trash2 className="size-4" />
              <span className="sr-only sm:not-sr-only">Delete</span>
            </button>
          </div>
        </div>

        <div className="mt-5 flex flex-wrap gap-x-6 gap-y-2 border-t border-border pt-4 text-sm text-muted">
          <span className="flex items-center gap-1.5">
            <Hash className="size-4" aria-hidden="true" />
            <span className="font-mono text-xs font-medium text-foreground">{brand.id}</span>
          </span>
          <span className="flex items-center gap-1.5">
            <CalendarDays className="size-4" aria-hidden="true" />
            {describeSchedule(brand.schedule)}
          </span>
          <span className="flex items-center gap-1.5">
            <CalendarClock className="size-4" aria-hidden="true" />
            {HOLIDAY_POLICY[brand.schedule.holidayPolicy].label}
          </span>
          <span className="flex items-center gap-1.5">
            <Users className="size-4" aria-hidden="true" />
            {coverage.assignedCount} assigned · min {brand.minDailyCoverage}/day
          </span>
          <span className="flex items-center gap-1.5">
            <ShieldCheck className="size-4" aria-hidden="true" />
            {coverage.percent === null ? (
              'Coverage not tracked (paused)'
            ) : (
              <span>
                <span className={`font-semibold ${coverageTone(coverage.percent)}`}>{Math.round(coverage.percent)}%</span> coverage · next 14 days
              </span>
            )}
          </span>
          <span className="flex items-center gap-1.5 text-xs">Added {parseIsoDate(brand.createdAt.slice(0, 10)).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</span>
        </div>
      </div>
    </section>
  )
}
