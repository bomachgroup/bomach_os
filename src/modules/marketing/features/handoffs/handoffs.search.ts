import { HANDOFF_STATUSES } from './handoffs.api'

export interface MarketingHandoffSearch {
  q: string
  status: 'all' | (typeof HANDOFF_STATUSES)[number]['value']
  page: number
}

export function validateMarketingHandoffSearch(
  search: Record<string, unknown>,
): MarketingHandoffSearch {
  const statuses = HANDOFF_STATUSES.map(({ value }) => value)
  const page = Number(search.page)
  return {
    q: typeof search.q === 'string' ? search.q.trim().slice(0, 120) : '',
    status: statuses.some((status) => status === search.status)
      ? (search.status as MarketingHandoffSearch['status'])
      : 'all',
    page: Number.isSafeInteger(page) && page > 0 ? Math.min(page, 100_000) : 1,
  }
}
