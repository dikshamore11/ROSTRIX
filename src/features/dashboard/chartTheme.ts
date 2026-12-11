import type { CSSProperties } from 'react'

/** Hex values (SVG attributes don't reliably resolve CSS variables). */
export const CHART_COLORS = {
  brand: '#6366f1',
  brandSoft: '#c7d2fe',
  violet: '#8b5cf6',
  sky: '#0ea5e9',
  teal: '#14b8a6',
  success: '#10b981',
  warning: '#f59e0b',
  danger: '#f43f5e',
  grid: '#eceef5',
  axis: '#8b91a7',
} as const

export const tooltipContentStyle: CSSProperties = {
  borderRadius: 12,
  border: '1px solid #e6e8f0',
  boxShadow: '0 12px 32px -12px rgba(30, 27, 75, 0.25)',
  padding: '8px 12px',
  fontSize: 12,
}

export const tooltipLabelStyle: CSSProperties = { color: '#1e1b4b', fontWeight: 600, marginBottom: 4 }

export const axisTick = { fill: CHART_COLORS.axis, fontSize: 12 }

/** Coverage → colour band used by coverage visualisations. */
export function coverageColor(coverage: number, target: number): string {
  if (coverage >= target) return CHART_COLORS.brand
  if (coverage >= target - 10) return CHART_COLORS.warning
  return CHART_COLORS.danger
}
