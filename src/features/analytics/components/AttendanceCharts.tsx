import { Bar, BarChart, CartesianGrid, Cell, ComposedChart, Legend, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { SectionCard } from '@/components/ui/SectionCard'
import type { AttendancePoint, MonthlyAttendance } from '@/services/analyticsService'
import { axisTick, CHART_COLORS, coverageColor, tooltipContentStyle, tooltipLabelStyle } from '@/features/dashboard/chartTheme'

const legendStyle = { fontSize: 12, paddingTop: 8 }
const pct = (v: unknown) => (typeof v === 'number' ? `${v}%` : '—')

interface AttendanceTrendProps {
  data: AttendancePoint[]
  weekly: boolean
  rate: number | null
}

/** Stacked present / absent / leave (+ scheduled future days) with the attendance-rate line. */
export function AttendanceTrend({ data, weekly, rate }: AttendanceTrendProps) {
  const hasFuture = data.some((d) => d.scheduled > 0)
  return (
    <SectionCard
      title="Attendance trend"
      description={`${weekly ? 'Weekly' : 'Daily'} person-days by status · attendance rate excludes approved leave`}
      action={
        <div className="text-right">
          <p className="text-xl font-semibold tabular-nums">{rate === null ? '—' : `${rate}%`}</p>
          <p className="text-[11px] text-muted">Attendance rate</p>
        </div>
      }
    >
      <div className="h-72">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={data} margin={{ top: 8, right: 4, left: -16, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke={CHART_COLORS.grid} />
            <XAxis dataKey="label" tick={axisTick} axisLine={false} tickLine={false} dy={8} minTickGap={16} />
            <YAxis yAxisId="people" tick={axisTick} axisLine={false} tickLine={false} allowDecimals={false} />
            <YAxis yAxisId="rate" orientation="right" domain={[0, 100]} tick={axisTick} axisLine={false} tickLine={false} tickFormatter={(v) => `${v}%`} width={44} />
            <Tooltip
              contentStyle={tooltipContentStyle}
              labelStyle={tooltipLabelStyle}
              cursor={{ fill: '#f4f3ff' }}
              formatter={(value, name) => (name === 'Attendance rate' ? pct(value) : value)}
            />
            <Legend wrapperStyle={legendStyle} iconType="circle" iconSize={8} />
            <Bar yAxisId="people" dataKey="present" name="Present" stackId="a" fill={CHART_COLORS.brand} maxBarSize={36} />
            {hasFuture && <Bar yAxisId="people" dataKey="scheduled" name="Scheduled" stackId="a" fill={CHART_COLORS.brandSoft} maxBarSize={36} />}
            <Bar yAxisId="people" dataKey="leave" name="On leave" stackId="a" fill="#a5f3fc" maxBarSize={36} />
            <Bar yAxisId="people" dataKey="absent" name="Absent" stackId="a" fill="#fda4af" radius={[6, 6, 0, 0]} maxBarSize={36} />
            <Line yAxisId="rate" type="monotone" dataKey="rate" name="Attendance rate" stroke={CHART_COLORS.violet} strokeWidth={2} dot={false} connectNulls />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </SectionCard>
  )
}

/** Six-month attendance and utilisation trend. */
export function MonthlyTrend({ data }: { data: MonthlyAttendance[] }) {
  return (
    <SectionCard title="Monthly attendance" description="Last 6 months · present and absent person-days with rates">
      <div className="h-72">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={data} margin={{ top: 8, right: 4, left: -16, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke={CHART_COLORS.grid} />
            <XAxis dataKey="label" tick={axisTick} axisLine={false} tickLine={false} dy={8} />
            <YAxis yAxisId="people" tick={axisTick} axisLine={false} tickLine={false} allowDecimals={false} />
            <YAxis yAxisId="rate" orientation="right" domain={[0, 100]} tick={axisTick} axisLine={false} tickLine={false} tickFormatter={(v) => `${v}%`} width={44} />
            <Tooltip
              contentStyle={tooltipContentStyle}
              labelStyle={tooltipLabelStyle}
              cursor={{ fill: '#f4f3ff' }}
              formatter={(value, name) => (String(name).includes('rate') || name === 'Utilisation' ? pct(value) : value)}
            />
            <Legend wrapperStyle={legendStyle} iconType="circle" iconSize={8} />
            <Bar yAxisId="people" dataKey="present" name="Present" fill="#c4b5fd" radius={[6, 6, 0, 0]} maxBarSize={28} />
            <Bar yAxisId="people" dataKey="absent" name="Absent" fill="#fda4af" radius={[6, 6, 0, 0]} maxBarSize={28} />
            <Line yAxisId="rate" type="monotone" dataKey="rate" name="Attendance rate" stroke={CHART_COLORS.brand} strokeWidth={2.5} dot={{ r: 3 }} connectNulls />
            <Line yAxisId="rate" type="monotone" dataKey="utilisation" name="Utilisation" stroke={CHART_COLORS.teal} strokeWidth={2} strokeDasharray="5 4" dot={false} connectNulls />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </SectionCard>
  )
}

/** Horizontal bars for coverage per brand, coloured against the target. */
export function CoverageBars({ data, target }: { data: Array<{ name: string; percent: number; color: string }>; target: number }) {
  return (
    <div style={{ height: Math.max(160, data.length * 34) }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ top: 0, right: 16, left: 0, bottom: 0 }}>
          <CartesianGrid horizontal={false} stroke={CHART_COLORS.grid} />
          <XAxis type="number" domain={[0, 100]} tick={axisTick} axisLine={false} tickLine={false} tickFormatter={(v) => `${v}%`} />
          <YAxis type="category" dataKey="name" tick={axisTick} axisLine={false} tickLine={false} width={110} />
          <Tooltip contentStyle={tooltipContentStyle} labelStyle={tooltipLabelStyle} cursor={{ fill: '#f4f3ff' }} formatter={(v) => [pct(v), `Coverage (target ${target}%)`]} />
          <Bar dataKey="percent" name="Coverage" radius={[0, 6, 6, 0]} maxBarSize={18}>
            {data.map((d) => (
              <Cell key={d.name} fill={coverageColor(d.percent, target)} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}
