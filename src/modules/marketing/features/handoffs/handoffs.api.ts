import { apiClient } from '@/shared/api/api-client'

export const HANDOFF_STATUSES = [
  { value: 'pending', label: 'Pending acceptance' },
  { value: 'accepted', label: 'Accepted' },
  { value: 'in_progress', label: 'In progress' },
  { value: 'completed', label: 'Completed' },
  { value: 'returned', label: 'Returned to sales' },
  { value: 'cancelled', label: 'Cancelled' },
] as const

export interface HandoffChecklistItem {
  id: number
  label: string
  is_required: boolean
  is_complete: boolean
  sort_order: number
  completed_by: string | null
  completed_at: string | null
}

export interface HandoffHistoryEvent {
  id: number
  event_type: string
  description: string
  actor: string
  from_value: Record<string, unknown>
  to_value: Record<string, unknown>
  created_at: string
}

export interface LeadHandoff {
  id: number
  lead_id: number
  lead_name: string
  lead_phone: string
  lead_email: string
  lead_division: string
  lead_status: string
  branch_id: number | null
  branch_name: string | null
  owner_id: number | null
  owner_name: string | null
  status: (typeof HANDOFF_STATUSES)[number]['value']
  status_display: string
  summary: string
  checklist: HandoffChecklistItem[]
  checklist_required_total: number
  checklist_required_complete: number
  created_by: string
  created_at: string
  updated_at: string
  history?: HandoffHistoryEvent[]
}

export interface HandoffListParams {
  search: string
  status: string
  limit: number
  offset: number
}

export interface HandoffListResult {
  total: number
  limit: number
  offset: number
  status_counts: Record<string, number>
  items: LeadHandoff[]
}

export interface HandoffOptions {
  leads: Array<{
    id: number
    name: string
    division: string
    status: string
    branch_id: number | null
    branch_name: string | null
  }>
  owners: Array<{
    id: number
    name: string
    designation: string
    branch_id: number | null
    branch_name: string | null
  }>
}

const basePath = '/leads/handoffs'

export const handoffsApi = {
  list: (params: HandoffListParams, signal?: AbortSignal) => {
    const query = new URLSearchParams({
      limit: String(params.limit),
      offset: String(params.offset),
    })
    if (params.search) query.set('search', params.search)
    if (params.status !== 'all') query.set('status', params.status)
    return apiClient.get<HandoffListResult>(`${basePath}?${query}`, { signal })
  },
  detail: (id: number, signal?: AbortSignal) =>
    apiClient.get<LeadHandoff>(`${basePath}/${id}`, { signal }),
  options: (search: string, leadId: number | null, signal?: AbortSignal) => {
    const query = new URLSearchParams()
    if (search) query.set('search', search)
    if (leadId) query.set('lead_id', String(leadId))
    return apiClient.get<HandoffOptions>(`${basePath}/options?${query}`, { signal })
  },
  create: (input: { lead_id: number; owner_id: number; summary: string }) =>
    apiClient.post<LeadHandoff>(basePath, input),
  update: (id: number, input: { owner_id?: number | null; summary?: string }) =>
    apiClient.patch<LeadHandoff>(`${basePath}/${id}`, input),
  updateStatus: (id: number, status: string) =>
    apiClient.post<LeadHandoff>(`${basePath}/${id}/status`, { status }),
  updateChecklist: (id: number, itemId: number, isComplete: boolean) =>
    apiClient.patch<LeadHandoff>(`${basePath}/${id}/checklist/${itemId}`, {
      is_complete: isComplete,
    }),
}
