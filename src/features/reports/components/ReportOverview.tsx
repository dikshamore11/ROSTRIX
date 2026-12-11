import { Activity, CalendarCheck, FileBarChart, FileText, LayoutGrid } from 'lucide-react'
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { EmptyState } from '@/components/ui/EmptyState'
import { SectionCard } from '@/components/ui/SectionCard'
import { axisTick, CHART_COLORS, tooltipContentStyle, tooltipLabelStyle } from '@/features/dashboard/chartTheme'
import { REPORT_TYPES, type ReportActivityStats, type ReportHistoryEntry } from '@/services/reportService'
import { cn } from '@/utils/cn'
import { formatRelativeTime } from '@/utils/date'
import { ACTION_META } from '../reportMeta'

const CATEGORY_COLORS = ['#8b5cf6', '#6366f1', '#0ea5e9', '#14b8a6', '#f472b6', '#a78bfa']

interface StatProps {
  label: string
  value: string
  hint: string
  icon: typeof FileText
  tone: string
}

function Stat({ label, value, hint, icon: Icon, tone }: StatProps) {
  return (
    <div className="card card-interactive group flex items-start gap-4 p-5">
      <span className={cn('grid size-11 shrink-0 place-items-center rounded-xl ring-1 transition-transform duration-200 group-hover:scale-105', tone)}>
        <Icon className="size-5" aria-hidden="true" />
      </span>
      <div className="min-w-0">
        <p className="text-sm font-medium text-muted">{label}</p>
        <p className="mt-0.5 text-2xl font-semibold tracking-tight tabular-nums">{value}</p>
        <p className="mt-0.5 truncate text-xs text-muted">{hint}</p>
      </div>
    </div>
  )
}

interface Props {
  stats: ReportActivityStats
  recent: ReportHistoryEntry[]
  onOpen: (entry: ReportHistoryEntry) => void
}

/** Report dashboard: activity KPIs, category mix, 14-day activity and the latest reports. */
export function ReportOverview({ stats, recent, onOpen }: Props) {
  const byCategory = REPORT_TYPES.map((t, i) => ({ name: t.label, value: stats.byCategory[t.id], color: CATEGORY_COLORS[i] }))
  const used = REPORT_TYPES.filter((t) => stats.byCategory[t.id] > 0).length

  return (
    <div className="space-y-4 print:hidden">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Total reports generated" value={String(stats.total)} hint={`${stats.exports} downloaded or printed`} icon={FileBarChart} tone="bg-violet-50 text-violet-600 ring-violet-100" />
        <Stat
          label="Generated this month"
          value={String(stats.thisMonth)}
          hint={new Date().toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}
          icon={CalendarCheck}
          tone="bg-sky-50 text-sky-600 ring-sky-100"
        />
        <Stat label="Report categories" value={String(REPORT_TYPES.length)} hint={`${used} used so far`} icon={LayoutGrid} tone="bg-emerald-50 text-emerald-600 ring-emerald-100" />
        <Stat
          label="Last activity"
          value={stats.last ? formatRelativeTime(stats.last.createdAt) : '—'}
          hint={stats.last ? stats.last.title : 'No reports generated yet'}
          icon={Activity}
          tone="bg-pink-50 text-pink-600 ring-pink-100"
        />
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <SectionCard title="Reports by category" description="All generated, downloaded and printed reports">
          {stats.total === 0 ? (
            <EmptyState icon={FileBarChart} title="No activity yet" description="Generate a report below to start tracking." />
          ) : (
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={byCategory} layout="vertical" margin={{ top: 0, right: 12, left: 0, bottom: 0 }}>
                  <CartesianGrid horizontal={false} stroke={CHART_COLORS.grid} />
                  <XAxis type="number" allowDecimals={false} tick={axisTick} axisLine={false} tickLine={false} />
                  <YAxis type="category" dataKey="name" width={118} tick={axisTick} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={tooltipContentStyle} labelStyle={tooltipLabelStyle} cursor={{ fill: '#f5f3ff' }} formatter={(v) => [v, 'Reports']} />
                  <Bar dataKey="value" radius={[0, 6, 6, 0]} maxBarSize={16}>
                    {byCategory.map((d) => (
                      <Cell key={d.name} fill={d.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </SectionCard>

        <SectionCard title="Activity" description="Reports per day, last 14 days">
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={stats.daily} margin={{ top: 8, right: 8, left: -24, bottom: 0 }}>
                <defs>
                  <linearGradient id="reportActivity" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#8b5cf6" stopOpacity={0.3} />
                    <stop offset="100%" stopColor="#8b5cf6" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid vertical={false} stroke={CHART_COLORS.grid} />
                <XAxis dataKey="label" tick={axisTick} axisLine={false} tickLine={false} minTickGap={20} />
                <YAxis allowDecimals={false} tick={axisTick} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={tooltipContentStyle} labelStyle={tooltipLabelStyle} formatter={(v) => [v, 'Reports']} />
                <Area type="monotone" dataKey="count" stroke="#8b5cf6" strokeWidth={2.5} fill="url(#reportActivity)" activeDot={{ r: 5, strokeWidth: 2, stroke: '#fff' }} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </SectionCard>

        <SectionCard title="Recent report activity" description="Latest five actions" bodyClassName="p-3">
          {recent.length === 0 ? (
            <EmptyState icon={Activity} title="Nothing yet" description="Generated and exported reports appear here." />
          ) : (
            <ul className="space-y-1">
              {recent.map((h) => {
                const meta = ACTION_META[h.action]
                return (
                  <li key={h.id}>
                    <button type="button" onClick={() => onOpen(h)} className="flex w-full items-center gap-3 rounded-xl p-2 text-left transition-colors hover:bg-surface-muted/70">
                      <span className={cn('grid size-8 shrink-0 place-items-center rounded-lg ring-1', meta.className)}>
                        <meta.icon className="size-4" aria-hidden="true" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium">{h.title}</span>
                        <span className="block truncate text-xs text-muted">
                          {meta.label} · {formatRelativeTime(h.createdAt)}
                        </span>
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </SectionCard>
      </div>
    </div>
  )
}
