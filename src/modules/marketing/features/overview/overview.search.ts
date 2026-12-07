const REPORTING_PERIODS = ['week', 'month', 'quarter'] as const

export type MarketingCommandCenterPeriod = (typeof REPORTING_PERIODS)[number]

export interface MarketingCommandCenterSearch {
  period: MarketingCommandCenterPeriod
}

export function validateMarketingCommandCenterSearch(
  search: Record<string, unknown>,
): MarketingCommandCenterSearch {
  return {
    period: REPORTING_PERIODS.includes(search.period as MarketingCommandCenterPeriod)
      ? (search.period as MarketingCommandCenterPeriod)
      : 'month',
  }
}

function localDate(value: Date): string {
  const year = value.getFullYear()
  const month = String(value.getMonth() + 1).padStart(2, '0')
  const day = String(value.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function commandCenterPeriodRange(
  period: MarketingCommandCenterPeriod,
  now = new Date(),
): { period_start: string; period_end: string } {
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const start =
    period === 'month'
      ? new Date(end.getFullYear(), end.getMonth(), 1)
      : new Date(end.getFullYear(), end.getMonth(), end.getDate() - (period === 'week' ? 6 : 89))

  return { period_start: localDate(start), period_end: localDate(end) }
}
