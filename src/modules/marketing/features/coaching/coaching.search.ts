import { COACHING_SESSION_STATUSES } from './coaching.api'

export interface MarketingCoachingSearch {
  q: string
  status: 'all' | (typeof COACHING_SESSION_STATUSES)[number]['value']
  period: 'week' | 'month' | 'quarter'
  view: 'sessions' | 'skills' | 'materials' | 'drills'
}

export function validateMarketingCoachingSearch(
  search: Record<string, unknown>,
): MarketingCoachingSearch {
  const statuses = COACHING_SESSION_STATUSES.map(({ value }) => value)
  return {
    q: typeof search.q === 'string' ? search.q.trim().slice(0, 120) : '',
    status: statuses.some((status) => status === search.status)
      ? (search.status as MarketingCoachingSearch['status'])
      : 'all',
    period: search.period === 'month' || search.period === 'quarter' ? search.period : 'week',
    view:
      search.view === 'skills' || search.view === 'materials' || search.view === 'drills'
        ? search.view
        : 'sessions',
  }
}
