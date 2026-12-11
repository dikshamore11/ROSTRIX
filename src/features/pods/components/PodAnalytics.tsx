import { Bar, BarChart, CartesianGrid, Cell, LabelList, Legend, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { SectionCard } from '@/components/ui/SectionCard'
import { axisTick, CHART_COLORS, coverageColor, tooltipContentStyle, tooltipLabelStyle } from '@/features/dashboard/chartTheme'
import { useProcesses } from '@/hooks/useBrands'
import { COVERAGE_TARGET } from '@/lib/brands'
import type { PodAvailabilityDay, PodOverview } from '@/services/podMetrics'

interface Props {
  rows: PodOverview[]
  /** 14-day availability per pod ID. */
  availability: Map<string, PodAvailabilityDay[]>
}

const legendStyle = { fontSize: 12, paddingTop: 8 }
const cursor = { fill: 'rgba(99, 102, 241, 0.06)' }

/** Pod-level analytics; every figure is derived from live employee, brand and coverage data. */
export function PodAnalytics({ rows, availability }: Props) {
  const processes = useProcesses()
  const label = (o: PodOverview) => o.pod.name

  const teams = rows.map((o) => ({ pod: label(o), Active: o.active.length, 'On leave': o.onLeave.length, Inactive: o.inactive.length }))
  const brands = rows.map((o) => ({ pod: label(o), brands: o.brands.length, color: o.pod.color }))
  const used = processes.filter((p) => rows.some((o) => o.members.some((e) => e.assignments.some((a) => a.processIds.includes(p.id)))))
  const processData = rows.map((o) => ({
    pod: label(o),
    ...Object.fromEntries(used.map((p) => [p.shortName, o.members.filter((e) => e.status !== 'inactive' && e.assignments.some((a) => a.processIds.includes(p.id))).length])),
  }))
  const coverage = rows.filter((o) => o.coverage !== null).map((o) => ({ pod: label(o), coverage: o.coverage as number }))
  const gaps = rows.map((o) => {
    const days = availability.get(o.pod.id) ?? []
    return { pod: label(o), seats: days.reduce((s, d) => s + d.shortfall, 0), days: days.filter((d) => d.shortfall > 0).length }
  })

  return (
    <section aria-labelledby="pod-analytics" className="space-y-4">
      <div>
        <h2 id="pod-analytics" className="section-title">
          Pod analytics
        </h2>
        <p className="section-subtitle">Team size, brand and process allocation, coverage and gaps across pods · next 14 days</p>
      </div>
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <SectionCard title="Team size distribution" description="Members per pod by current availability">
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={teams} layout="vertical" margin={{ top: 0, right: 16, left: 0, bottom: 0 }} barCategoryGap="28%">
                <CartesianGrid horizontal={false} stroke={CHART_COLORS.grid} />
                <XAxis type="number" allowDecimals={false} tick={axisTick} axisLine={false} tickLine={false} />
                <YAxis type="category" dataKey="pod" tick={axisTick} axisLine={false} tickLine={false} width={64} />
                <Tooltip cursor={cursor} contentStyle={tooltipContentStyle} labelStyle={tooltipLabelStyle} />
                <Legend wrapperStyle={legendStyle} iconType="circle" iconSize={8} />
                <Bar dataKey="Active" stackId="t" fill={CHART_COLORS.brand} stroke="#fff" strokeWidth={2} />
                <Bar dataKey="On leave" stackId="t" fill={CHART_COLORS.warning} stroke="#fff" strokeWidth={2} />
                <Bar dataKey="Inactive" stackId="t" fill="#cbd5e1" stroke="#fff" strokeWidth={2} radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </SectionCard>

        <SectionCard title="Brand allocation" description="Brands owned by each pod">
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={brands} margin={{ top: 20, right: 8, left: -20, bottom: 0 }} barCategoryGap="35%">
                <CartesianGrid vertical={false} stroke={CHART_COLORS.grid} />
                <XAxis dataKey="pod" tick={axisTick} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={axisTick} axisLine={false} tickLine={false} />
                <Tooltip cursor={cursor} contentStyle={tooltipContentStyle} labelStyle={tooltipLabelStyle} formatter={(v) => [v, 'Brands']} />
                <Bar dataKey="brands" radius={[4, 4, 0, 0]} maxBarSize={44}>
                  {brands.map((b) => (
                    <Cell key={b.pod} fill={b.color} />
                  ))}
                  <LabelList dataKey="brands" position="top" style={{ fill: '#1e1b4b', fontSize: 12, fontWeight: 600 }} />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </SectionCard>

        <SectionCard title="Process allocation" description="Active members assigned to each process (any brand)">
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={processData} margin={{ top: 8, right: 8, left: -20, bottom: 0 }} barCategoryGap="30%">
                <CartesianGrid vertical={false} stroke={CHART_COLORS.grid} />
                <XAxis dataKey="pod" tick={axisTick} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={axisTick} axisLine={false} tickLine={false} />
                <Tooltip cursor={cursor} contentStyle={tooltipContentStyle} labelStyle={tooltipLabelStyle} />
                <Legend wrapperStyle={legendStyle} iconType="circle" iconSize={8} />
                {used.map((p, i) => (
                  <Bar key={p.id} dataKey={p.shortName} name={p.name} stackId="p" fill={p.color} stroke="#fff" strokeWidth={2} maxBarSize={44} radius={i === used.length - 1 ? [4, 4, 0, 0] : undefined} />
                ))}
              </BarChart>
            </ResponsiveContainer>
          </div>
        </SectionCard>

        <SectionCard title="Pod-wise coverage" description={`Average coverage of each pod's brands · dashed line = ${COVERAGE_TARGET}% target`}>
          <div className="h-64">
            {coverage.length === 0 ? (
              <p className="grid h-full place-items-center text-sm text-muted">No tracked brands.</p>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={coverage} margin={{ top: 20, right: 8, left: -20, bottom: 0 }} barCategoryGap="35%">
                  <CartesianGrid vertical={false} stroke={CHART_COLORS.grid} />
                  <XAxis dataKey="pod" tick={axisTick} axisLine={false} tickLine={false} />
                  <YAxis domain={[0, 100]} tick={axisTick} axisLine={false} tickLine={false} unit="%" />
                  <Tooltip cursor={cursor} contentStyle={tooltipContentStyle} labelStyle={tooltipLabelStyle} formatter={(v) => [`${v}%`, 'Coverage']} />
                  <ReferenceLine y={COVERAGE_TARGET} stroke={CHART_COLORS.axis} strokeDasharray="4 4" />
                  <Bar dataKey="coverage" radius={[4, 4, 0, 0]} maxBarSize={44}>
                    {coverage.map((c) => (
                      <Cell key={c.pod} fill={coverageColor(c.coverage, COVERAGE_TARGET)} />
                    ))}
                    <LabelList dataKey="coverage" position="top" formatter={(v) => `${v}%`} style={{ fill: '#1e1b4b', fontSize: 12, fontWeight: 600 }} />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </SectionCard>

        <SectionCard title="Staffing gaps" description="Unfilled brand seats per pod over the next 14 days" className="xl:col-span-2">
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={gaps} layout="vertical" margin={{ top: 0, right: 40, left: 0, bottom: 0 }} barCategoryGap="30%">
                <CartesianGrid horizontal={false} stroke={CHART_COLORS.grid} />
                <XAxis type="number" allowDecimals={false} tick={axisTick} axisLine={false} tickLine={false} />
                <YAxis type="category" dataKey="pod" tick={axisTick} axisLine={false} tickLine={false} width={64} />
                <Tooltip
                  cursor={cursor}
                  contentStyle={tooltipContentStyle}
                  labelStyle={tooltipLabelStyle}
                  formatter={(v, _n, item) => [`${v} seats on ${(item.payload as { days: number }).days} day(s)`, 'Shortfall']}
                />
                <Bar dataKey="seats" fill={CHART_COLORS.danger} radius={[0, 4, 4, 0]} maxBarSize={28}>
                  <LabelList dataKey="seats" position="right" style={{ fill: '#1e1b4b', fontSize: 12, fontWeight: 600 }} />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </SectionCard>
      </div>
    </section>
  )
}
