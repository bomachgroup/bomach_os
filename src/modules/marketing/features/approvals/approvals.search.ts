const QUEUES = new Set(['mine', 'all', 'unassigned'])
const STATUSES = new Set([
  'pending',
  'unassigned',
  'changes_requested',
  'approved',
  'rejected',
  'all',
])
const TYPES = new Set([
  'campaign_request',
  'content_asset',
  'partner_report',
  'partner_commission',
  'all',
])

export interface MarketingApprovalsSearch {
  queue: 'mine' | 'all' | 'unassigned'
  status: 'pending' | 'unassigned' | 'changes_requested' | 'approved' | 'rejected' | 'all'
  type: string
  branchId: string
  search: string
  reviewId?: number
}

function positiveId(value: unknown): number | undefined {
  const parsed = typeof value === 'string' && value.trim() === '' ? NaN : Number(value)
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : undefined
}

export function validateMarketingApprovalsSearch(
  search: Record<string, unknown>,
): MarketingApprovalsSearch {
  const queue = (
    typeof search.queue === 'string' && QUEUES.has(search.queue) ? search.queue : 'mine'
  ) as MarketingApprovalsSearch['queue']
  const status = (
    typeof search.status === 'string' && STATUSES.has(search.status) ? search.status : 'pending'
  ) as MarketingApprovalsSearch['status']
  const type = typeof search.type === 'string' && TYPES.has(search.type) ? search.type : 'all'
  const branchId =
    search.branchId === 'all' ||
    (typeof search.branchId === 'string' && /^\d+$/.test(search.branchId))
      ? String(search.branchId)
      : 'all'
  const searchText = typeof search.search === 'string' ? search.search.slice(0, 120) : ''
  return {
    queue,
    status,
    type,
    branchId,
    search: searchText,
    reviewId: positiveId(search.review_id),
  }
}
