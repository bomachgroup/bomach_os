export interface MarketingTeamSearch {
  q: string
  department: string
  status: 'all' | 'active' | 'inactive'
  page: number
}

export function validateMarketingTeamSearch(search: Record<string, unknown>): MarketingTeamSearch {
  const page = Number(search.page)
  return {
    q: typeof search.q === 'string' ? search.q.trim().slice(0, 120) : '',
    department:
      typeof search.department === 'string' && /^\d{1,10}$/.test(search.department)
        ? search.department
        : '',
    status: search.status === 'active' || search.status === 'inactive' ? search.status : 'all',
    page: Number.isSafeInteger(page) && page > 0 ? Math.min(page, 100_000) : 1,
  }
}
