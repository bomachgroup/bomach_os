const TABS = ['overview', 'leads', 'content', 'revenue', 'team'] as const
const SCENARIOS = ['conservative', 'base', 'stretch'] as const
const TARGET_STATUSES = ['all', 'on_track', 'at_risk', 'off_track', 'completed'] as const
const PERIODS = ['week', 'month', 'quarter'] as const

function validDate(value: unknown): string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return ''
  const date = new Date(`${value}T00:00:00Z`)
  return Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value ? '' : value
}

export interface MarketingTargetsSearch {
  periodStart: string
  periodEnd: string
  q: string
  status: (typeof TARGET_STATUSES)[number]
}

export function validateMarketingTargetsSearch(
  search: Record<string, unknown>,
): MarketingTargetsSearch {
  return {
    periodStart: validDate(search.periodStart),
    periodEnd: validDate(search.periodEnd),
    q: typeof search.q === 'string' ? search.q.trim().slice(0, 120) : '',
    status: TARGET_STATUSES.includes(search.status as (typeof TARGET_STATUSES)[number])
      ? (search.status as MarketingTargetsSearch['status'])
      : 'all',
  }
}

export interface MarketingForecastSearch {
  periodStart: string
  periodEnd: string
  scenario: (typeof SCENARIOS)[number]
}

export function validateMarketingForecastSearch(
  search: Record<string, unknown>,
): MarketingForecastSearch {
  return {
    periodStart: validDate(search.periodStart),
    periodEnd: validDate(search.periodEnd),
    scenario: SCENARIOS.includes(search.scenario as (typeof SCENARIOS)[number])
      ? (search.scenario as MarketingForecastSearch['scenario'])
      : 'base',
  }
}

export interface MarketingAnalyticsSearch {
  period: (typeof PERIODS)[number]
  tab: (typeof TABS)[number]
}

export function validateMarketingAnalyticsSearch(
  search: Record<string, unknown>,
): MarketingAnalyticsSearch {
  return {
    period: PERIODS.includes(search.period as (typeof PERIODS)[number])
      ? (search.period as MarketingAnalyticsSearch['period'])
      : 'week',
    tab: TABS.includes(search.tab as (typeof TABS)[number])
      ? (search.tab as MarketingAnalyticsSearch['tab'])
      : 'overview',
  }
}
