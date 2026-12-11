import {
  SUPPORT_PERIODS,
  SUPPORT_PRIORITIES,
  SUPPORT_SOURCES,
  SUPPORT_STATUSES,
  SUPPORT_TYPES,
} from './support.api'

const STATUSES = ['all', ...SUPPORT_STATUSES.map(({ value }) => value)] as const
const SOURCES = ['all', ...SUPPORT_SOURCES.map(({ value }) => value)] as const
const PRIORITIES = ['all', ...SUPPORT_PRIORITIES.map(({ value }) => value)] as const
const TYPES = ['all', ...SUPPORT_TYPES.map(({ value }) => value)] as const
const PERIODS = SUPPORT_PERIODS.map(({ value }) => value) as readonly string[]

export interface MarketingSupportSearch {
  q: string
  period: 'week' | 'month' | 'quarter'
  status: (typeof STATUSES)[number]
  source: (typeof SOURCES)[number]
  priority: (typeof PRIORITIES)[number]
  inquiryType: (typeof TYPES)[number]
  branchId: string
  page: number
}

function positiveId(value: unknown): string {
  const raw = typeof value === 'number' ? String(value) : value
  return typeof raw === 'string' && /^\d{1,12}$/.test(raw) && Number(raw) > 0 ? raw : ''
}

export function validateMarketingSupportSearch(
  search: Record<string, unknown>,
): MarketingSupportSearch {
  const page = Number(search.page)
  return {
    q: typeof search.q === 'string' ? search.q.trim().slice(0, 120) : '',
    period: PERIODS.includes(search.period as string)
      ? (search.period as MarketingSupportSearch['period'])
      : 'week',
    status: STATUSES.includes(search.status as MarketingSupportSearch['status'])
      ? (search.status as MarketingSupportSearch['status'])
      : 'all',
    source: SOURCES.includes(search.source as MarketingSupportSearch['source'])
      ? (search.source as MarketingSupportSearch['source'])
      : 'all',
    priority: PRIORITIES.includes(search.priority as MarketingSupportSearch['priority'])
      ? (search.priority as MarketingSupportSearch['priority'])
      : 'all',
    inquiryType: TYPES.includes(search.inquiryType as MarketingSupportSearch['inquiryType'])
      ? (search.inquiryType as MarketingSupportSearch['inquiryType'])
      : 'all',
    branchId: positiveId(search.branchId),
    page: Number.isSafeInteger(page) && page > 0 ? Math.min(page, 100_000) : 1,
  }
}

function dateString(value: Date): string {
  return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, '0')}-${String(value.getDate()).padStart(2, '0')}`
}

export function supportPeriodRange(period: MarketingSupportSearch['period'], now = new Date()) {
  const days = period === 'quarter' ? 90 : period === 'month' ? 30 : 7
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate() - days + 1)
  return { dateFrom: dateString(start), dateTo: dateString(today) }
}
