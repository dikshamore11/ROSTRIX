/**
 * DEMO SEED — fictional D2C brands and processes used to initialise the
 * local brand / process stores. Any resemblance to real brands is accidental.
 */
import { OPERATING_PRESETS, type OperatingPresetId } from '@/lib/brands'
import type { Brand, BrandProcessRule, BrandStatus, OperatingSchedule, Process } from '@/types/domain'

export function buildProcessSeed(): Process[] {
  const now = new Date().toISOString()
  const base = { createdAt: now, updatedAt: now, status: 'active' as const }
  return [
    { ...base, id: 'proc-cs', name: 'Customer Support', shortName: 'CS', description: 'Order queries, complaints and post-purchase help across chat, email and voice.', custom: false, color: '#6366f1', category: 'customer_care', priority: 'critical', defaultMinStaff: 2 },
    { ...base, id: 'proc-acc', name: 'Abandoned Cart Conversion', shortName: 'ACC', description: 'Outbound follow-ups that recover carts left at checkout.', custom: false, color: '#f59e0b', category: 'sales', priority: 'high', defaultMinStaff: 1 },
    { ...base, id: 'proc-retention', name: 'Retention', shortName: 'RET', description: 'Win-back, subscription renewals and loyalty outreach.', custom: false, color: '#10b981', category: 'retention', priority: 'medium', defaultMinStaff: 1 },
    { ...base, id: 'proc-ndr', name: 'Non-Delivery Report', shortName: 'NDR', description: 'Resolving failed deliveries with customers and courier partners.', custom: false, color: '#ef4444', category: 'logistics', priority: 'high', defaultMinStaff: 1 },
    { ...base, id: 'proc-returns', name: 'Returns & Exchanges', shortName: 'RTX', description: 'Return pickups, exchanges and refund approvals.', custom: true, color: '#0ea5e9', category: 'logistics', priority: 'medium', defaultMinStaff: 1 },
  ]
}

const preset = (id: OperatingPresetId): OperatingSchedule => {
  const s = OPERATING_PRESETS.find((p) => p.id === id)!.schedule
  return { days: [...s.days], holidayPolicy: s.holidayPolicy }
}

type Rule = [process: string, minStaff: number, schedule?: OperatingPresetId]

interface SeedRow {
  id: string
  name: string
  industry: string
  description: string
  pod: 'aurora' | 'nova' | 'zenith' | 'vertex'
  status?: BrandStatus
  calendar: OperatingPresetId
  minDaily: number
  rules: Rule[]
  color: string
}

const ROWS: SeedRow[] = [
  { id: 'BR-101', name: 'Lumora Skin', industry: 'Beauty & Personal Care', description: 'Clean, dermatologist-tested skincare sold direct to consumers.', pod: 'aurora', calendar: 'all_year', minDaily: 3, rules: [['cs', 2], ['acc', 1, 'sundays_holidays_off'], ['retention', 1]], color: '#ec4899' },
  { id: 'BR-102', name: 'Brewvara Coffee', industry: 'Food & Beverage', description: 'Single-estate coffee subscriptions roasted to order.', pod: 'aurora', calendar: 'all_year', minDaily: 2, rules: [['cs', 1], ['acc', 1], ['ndr', 1]], color: '#a16207' },
  { id: 'BR-103', name: 'Threadloom', industry: 'Fashion & Apparel', description: 'Handloom-inspired everyday wear for men and women.', pod: 'nova', calendar: 'all_year', minDaily: 3, rules: [['cs', 2], ['acc', 1], ['returns', 1]], color: '#8b5cf6' },
  { id: 'BR-104', name: 'Nestora Home', industry: 'Home & Living', description: 'Modular furniture and home décor shipped flat-packed.', pod: 'nova', calendar: 'except_holidays', minDaily: 2, rules: [['cs', 1], ['ndr', 1], ['retention', 1]], color: '#0f766e' },
  { id: 'BR-105', name: 'Tailtide Pet Co.', industry: 'Pet Care', description: 'Fresh pet food and grooming essentials on subscription.', pod: 'zenith', calendar: 'except_holidays', minDaily: 2, rules: [['cs', 1], ['acc', 1], ['ndr', 1]], color: '#f97316' },
  { id: 'BR-106', name: 'Vanaveda Wellness', industry: 'Health & Wellness', description: 'Ayurvedic supplements and herbal wellness kits.', pod: 'zenith', calendar: 'sundays_holidays_off', minDaily: 2, rules: [['cs', 1], ['retention', 1]], color: '#16a34a' },
  { id: 'BR-107', name: 'Bloomkin Baby', industry: 'Baby & Kids', description: 'Organic baby care, diapers and nursery essentials.', pod: 'aurora', calendar: 'except_holidays', minDaily: 3, rules: [['cs', 2], ['ndr', 1], ['returns', 1]], color: '#f472b6' },
  { id: 'BR-108', name: 'Voltrix Audio', industry: 'Consumer Electronics', description: 'Wireless earbuds, speakers and audio accessories.', pod: 'vertex', calendar: 'all_year', minDaily: 3, rules: [['cs', 2], ['ndr', 1], ['returns', 1]], color: '#0ea5e9' },
  { id: 'BR-109', name: 'Saanvika Jewels', industry: 'Jewellery & Accessories', description: 'Demi-fine jewellery with lifetime plating warranty.', pod: 'nova', calendar: 'sundays_holidays_off', minDaily: 2, rules: [['cs', 1], ['retention', 1]], color: '#ca8a04' },
  { id: 'BR-110', name: 'StrideLoop', industry: 'Footwear & Sports', description: 'Performance running shoes and athleisure.', pod: 'vertex', calendar: 'except_holidays', minDaily: 2, rules: [['cs', 1], ['acc', 1]], color: '#dc2626' },
  { id: 'BR-111', name: 'Crumbwell Snacks', industry: 'Food & Beverage', description: 'Millet-based baked snacks and healthy munchies.', pod: 'zenith', status: 'paused', calendar: 'sundays_holidays_off', minDaily: 2, rules: [['cs', 1], ['ndr', 1]], color: '#b45309' },
  { id: 'BR-112', name: 'Mirelle Haircare', industry: 'Beauty & Personal Care', description: 'Sulphate-free haircare for Indian hair types.', pod: 'vertex', status: 'onboarding', calendar: 'sundays_holidays_off', minDaily: 1, rules: [['cs', 1], ['acc', 1]], color: '#7c3aed' },
]

export function buildBrandSeed(): Brand[] {
  const now = new Date().toISOString()
  return ROWS.map((r) => ({
    id: r.id,
    name: r.name,
    description: r.description,
    industry: r.industry,
    status: r.status ?? 'active',
    podId: `pod-${r.pod}`,
    color: r.color,
    schedule: preset(r.calendar),
    minDailyCoverage: r.minDaily,
    processes: r.rules.map(([p, minStaff, schedule]): BrandProcessRule => ({ processId: `proc-${p}`, minStaff, schedule: schedule ? preset(schedule) : null })),
    createdAt: now,
    updatedAt: now,
  }))
}
