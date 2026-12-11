const VIEWS = new Set(['meetings', 'actions', 'decisions'])

export interface MarketingMeetingsSearch {
  view: 'meetings' | 'actions' | 'decisions'
  branchId: string
  status: string
  search: string
  meeting: number
}

export function validateMarketingMeetingsSearch(
  search: Record<string, unknown>,
): MarketingMeetingsSearch {
  const view = (
    typeof search.view === 'string' && VIEWS.has(search.view) ? search.view : 'meetings'
  ) as MarketingMeetingsSearch['view']
  const branchId =
    search.branchId === 'all' ||
    (typeof search.branchId === 'string' && /^\d+$/.test(search.branchId))
      ? String(search.branchId)
      : 'all'
  const status =
    typeof search.status === 'string' &&
    ['upcoming', 'scheduled', 'completed', 'cancelled', 'all'].includes(search.status)
      ? search.status
      : 'upcoming'
  const query = typeof search.search === 'string' ? search.search.slice(0, 120) : ''
  const meeting = Number(search.meeting)
  return {
    view,
    branchId,
    status,
    search: query,
    meeting: Number.isInteger(meeting) && meeting > 0 ? meeting : 0,
  }
}
