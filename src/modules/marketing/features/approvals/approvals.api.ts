import { apiClient } from '@/shared/api/api-client'

export type MarketingReviewType =
  'campaign_request' | 'content_asset' | 'partner_report' | 'partner_commission'
export type MarketingReviewStatus =
  'pending' | 'unassigned' | 'changes_requested' | 'approved' | 'rejected'

export interface MarketingApprovalItem {
  source_type: MarketingReviewType
  source_id: number
  branch_id: number | null
  branch_name: string
  source_status: string
  submitted_at: string | null
  submitted_by_id: number | null
  submitted_by_name: string
  title: string
  description: string
  context: Record<string, string | number | null | undefined>
  source_link: string
  review_id: number
  review_status: MarketingReviewStatus
  current_round: number
  assigned_reviewers: Array<{
    id: number
    reviewer_id: number | null
    reviewer_name: string
    round: number
    status: string
    note: string
    is_current_user: boolean
  }>
  assigned_to_me: boolean
  can_route: boolean
  events: Array<{
    id: number
    event_type: string
    actor_name: string
    details: Record<string, unknown>
    created_at: string
  }>
}

export interface MarketingApprovalList {
  count: number
  items: MarketingApprovalItem[]
  branches: Array<{ id: number; name: string }>
  can_manage_routing: boolean
  review_types: Array<{ value: MarketingReviewType; label: string }>
}

export interface MarketingReviewerOption {
  user_id: number
  employee_id: number
  name: string
  email: string
  branch_id: number | null
  branch_name: string
  role_name: string
}

function toQuery(values: Record<string, string | number | undefined>) {
  const params = new URLSearchParams()
  Object.entries(values).forEach(([key, value]) => {
    if (value !== undefined && value !== '') params.set(key, String(value))
  })
  return params.toString()
}

export const marketingApprovalsApi = {
  list: (
    filters: { queue: string; status: string; type: string; branchId: string; search: string },
    signal?: AbortSignal,
  ) => {
    const query = toQuery({
      queue: filters.queue,
      status: filters.status,
      review_type: filters.type === 'all' ? undefined : filters.type,
      branch_id: filters.branchId === 'all' ? undefined : filters.branchId,
      search: filters.search,
    })
    return apiClient.get<MarketingApprovalList>(`/marketing/approvals?${query}`, { signal })
  },
  decide: (
    type: MarketingReviewType,
    id: number,
    action: 'approve' | 'reject' | 'request_changes',
    note: string,
  ) =>
    apiClient.post<MarketingApprovalItem>(`/marketing/approvals/${type}/${id}/decision`, {
      action,
      note,
    }),
  route: (type: MarketingReviewType, id: number, reviewer_ids: number[]) =>
    apiClient.post<MarketingApprovalItem>(`/marketing/approvals/${type}/${id}/reviewers`, {
      reviewer_ids,
    }),
  routingOptions: (type: MarketingReviewType, branchId: number | null, signal?: AbortSignal) => {
    const query = toQuery({ review_type: type, branch_id: branchId ?? undefined })
    return apiClient.get<{ reviewers: MarketingReviewerOption[] }>(
      `/marketing/approvals/routing-options?${query}`,
      { signal },
    )
  },
  routing: (signal?: AbortSignal) =>
    apiClient.get<{
      items: Array<{
        review_type: MarketingReviewType
        branch_id: number | null
        reviewer_ids: number[]
      }>
    }>('/marketing/approvals/routing', { signal }),
  saveRule: (review_type: MarketingReviewType, branch_id: number | null, reviewer_ids: number[]) =>
    apiClient.put('/marketing/approvals/routing', { review_type, branch_id, reviewer_ids }),
}
