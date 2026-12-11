import { Area, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { SectionCard } from '@/components/ui/SectionCard'
import type { AttendancePoint } from '@/services/dashboardService'
import { axisTick, CHART_COLORS, tooltipContentStyle, tooltipLabelStyle } from '../../chartTheme'

interface Props {
  className?: string
  data: AttendancePoint[]
}

export function AttendanceTrendChart({ data, className }: Props) {
  const present = data.reduce((s, d) => s + d.present, 0)
  const scheduled = data.reduce((s, d) => s + d.scheduled, 0)
  const avgRate = scheduled ? ((present / scheduled) * 100).toFixed(1) : '0'

  return (
    <SectionCard
      className={className}
      title="Weekly attendance trend"
      description="Present vs scheduled headcount, last 7 days"
      action={
        <div className="text-right">
          <p className="text-xl font-semibold tabular-nums">{avgRate}%</p>
          <p className="text-[11px] text-muted">Avg. attendance</p>
        </div>
      }
    >
      <div className="mb-3 flex items-center gap-4 text-xs text-muted">
        <span className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-full" style={{ backgroundColor: CHART_COLORS.brand }} /> Present
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-0.5 w-3 rounded-full" style={{ backgroundColor: CHART_COLORS.violet }} /> Scheduled
        </span>
      </div>
      <div className="h-64">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={data} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
            <defs>
              <linearGradient id="attendanceFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={CHART_COLORS.brand} stopOpacity={0.28} />
                <stop offset="100%" stopColor={CHART_COLORS.brand} stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid vertical={false} stroke={CHART_COLORS.grid} />
            <XAxis dataKey="day" tick={axisTick} axisLine={false} tickLine={false} dy={8} />
            <YAxis tick={axisTick} axisLine={false} tickLine={false} domain={[15, 32]} allowDecimals={false} />
            <Tooltip
              contentStyle={tooltipContentStyle}
              labelStyle={tooltipLabelStyle}
              labelFormatter={(label, payload) => {
                const point = payload?.[0]?.payload as AttendancePoint | undefined
                return point ? `${label} · ${point.date} · ${point.rate}%` : String(label)
              }}
              cursor={{ stroke: CHART_COLORS.brandSoft, strokeWidth: 1.5 }}
            />
            <Area
              type="monotone"
              dataKey="present"
              name="Present"
              stroke={CHART_COLORS.brand}
              strokeWidth={2.5}
              fill="url(#attendanceFill)"
              activeDot={{ r: 5, strokeWidth: 2, stroke: '#fff' }}
            />
            <Line
              type="monotone"
              dataKey="scheduled"
              name="Scheduled"
              stroke={CHART_COLORS.violet}
              strokeWidth={2}
              strokeDasharray="5 5"
              dot={false}
              activeDot={{ r: 4 }}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </SectionCard>
  )
}
