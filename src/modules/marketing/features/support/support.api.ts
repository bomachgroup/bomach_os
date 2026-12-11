import { apiClient } from '@/shared/api/api-client'

export const SUPPORT_PERIODS = [
  { value: 'week', label: 'Last 7 days' },
  { value: 'month', label: 'Last 30 days' },
  { value: 'quarter', label: 'Last 90 days' },
] as const

export const SUPPORT_STATUSES = [
  { value: 'new', label: 'New' },
  { value: 'contacted', label: 'Contacted' },
  { value: 'in_progress', label: 'In progress' },
  { value: 'escalated', label: 'Escalated' },
  { value: 'resolved', label: 'Resolved' },
] as const

export const SUPPORT_TYPES = [
  { value: 'support', label: 'Support' },
  { value: 'complaint', label: 'Complaint' },
  { value: 'general', label: 'General inquiry' },
  { value: 'follow_up', label: 'Follow-up' },
  { value: 'sales', label: 'Sales' },
] as const

export const SUPPORT_PRIORITIES = [
  { value: 'low', label: 'Low' },
  { value: 'medium', label: 'Medium' },
  { value: 'high', label: 'High' },
  { value: 'urgent', label: 'Urgent' },
] as const

export const SUPPORT_SOURCES = [
  { value: 'website', label: 'Website' },
  { value: 'phone', label: 'Phone' },
  { value: 'whatsapp', label: 'WhatsApp' },
  { value: 'email', label: 'Email' },
  { value: 'walk_in', label: 'Walk-in' },
  { value: 'referral', label: 'Referral' },
] as const

export type SupportPeriod = (typeof SUPPORT_PERIODS)[number]['value']
export type SupportInquiryStatus = (typeof SUPPORT_STATUSES)[number]['value']
export type SupportInquiryType = (typeof SUPPORT_TYPES)[number]['value']
export type SupportPriority = (typeof SUPPORT_PRIORITIES)[number]['value']
export type SupportSource = (typeof SUPPORT_SOURCES)[number]['value']

export interface SupportInquiryDto {
  id: number
  lead_name: string
  email: string
  phone: string
  source: string
  inquiry_type: string
  priority: SupportPriority
  status: SupportInquiryStatus
  assigned_agent_id: number | null
  assigned_agent: string | null
  branch_id: number | null
  branch_name: string | null
  is_missed: boolean
  response_time_minutes: number | null
  channel: string
  notes: string
  first_contact_at: string | null
  resolved_at: string | null
  created_at: string
}

export interface SupportInquiryListDto {
  total: number
  open_count: number
  new_count: number
  pending_followups: number
  avg_response_time: number
  response_count: number
  limit: number
  offset: number
  inquiries: SupportInquiryDto[]
}

export interface SupportRoutingChoiceDto {
  id: number
  name: string
  branch_id: number | null
}

export interface SupportRoutingOptionsDto {
  branches: SupportRoutingChoiceDto[]
  agents: SupportRoutingChoiceDto[]
}

export interface SupportFollowUpDto {
  id: number
  inquiry_id: number
  inquiry_lead_name: string
  action: string
  scheduled_at: string
  agent: string | null
  status: 'pending' | 'completed' | 'missed' | 'cancelled'
  schedule_type: 'today' | 'tomorrow' | 'overdue' | string
  notes: string
}

export interface SupportInquiryListParams {
  search: string
  status: string
  source: string
  priority: string
  inquiryType: string
  branchId: string
  dateFrom: string
  dateTo: string
  limit: number
  offset: number
}

export interface SupportInquiryCreateInput {
  lead_name: string
  phone: string
  email: string
  source: SupportSource
  inquiry_type: SupportInquiryType
  priority: SupportPriority
  channel: string
  branch_id: number | null
  assigned_agent_id: number | null
  notes: string
}

export interface SupportFollowUpCreateInput {
  inquiry_id: number
  agent_id: number | null
  action: string
  scheduled_at: string
  schedule_type: 'today' | 'tomorrow' | 'scheduled' | 'overdue'
  notes: string
}

function queryString(params: SupportInquiryListParams): string {
  const query = new URLSearchParams({
    limit: String(params.limit),
    offset: String(params.offset),
  })
  const values: Array<[string, string]> = [
    ['search', params.search],
    ['status', params.status],
    ['source', params.source],
    ['priority', params.priority],
    ['inquiry_type', params.inquiryType],
    ['branch_id', params.branchId],
    ['date_from', params.dateFrom],
    ['date_to', params.dateTo],
  ]
  for (const [key, value] of values) if (value) query.set(key, value)
  return query.toString()
}

export const marketingSupportApi = {
  list: (params: SupportInquiryListParams, signal?: AbortSignal) =>
    apiClient.get<SupportInquiryListDto>(`/csrc/inquiries?${queryString(params)}`, { signal }),
  detail: (inquiryId: number, signal?: AbortSignal) =>
    apiClient.get<SupportInquiryDto>(`/csrc/inquiries/${inquiryId}`, { signal }),
  routingOptions: (signal?: AbortSignal) =>
    apiClient.get<SupportRoutingOptionsDto>('/csrc/inquiries/options', { signal }),
  followUps: (inquiryId: number, signal?: AbortSignal) =>
    apiClient.get<SupportFollowUpDto[]>(`/csrc/followups?inquiry_id=${inquiryId}`, { signal }),
  create: (input: SupportInquiryCreateInput) =>
    apiClient.post<SupportInquiryDto>('/csrc/inquiries', input),
  assign: (inquiryId: number, agentId: number | null) =>
    apiClient.post<SupportInquiryDto>(`/csrc/inquiries/${inquiryId}/assign`, {
      agent_id: agentId,
    }),
  updateStatus: (inquiryId: number, status: SupportInquiryStatus) =>
    apiClient.patch<SupportInquiryDto>(`/csrc/inquiries/${inquiryId}/status`, { status }),
  createFollowUp: (input: SupportFollowUpCreateInput) =>
    apiClient.post<SupportFollowUpDto>('/csrc/followups', input),
  updateFollowUpStatus: (followUpId: number, status: SupportFollowUpDto['status']) =>
    apiClient.patch<SupportFollowUpDto>(`/csrc/followups/${followUpId}`, { status }),
}
