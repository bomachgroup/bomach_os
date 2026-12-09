import { apiClient } from '@/shared/api/api-client'
import { LEAD_DIVISIONS as PIPELINE_LEAD_DIVISIONS, LEAD_STAGES } from '../pipeline/pipeline.api'

export const LEAD_SOURCES = [
  { value: 'facebook_ad', label: 'Facebook ad' },
  { value: 'instagram', label: 'Instagram' },
  { value: 'tiktok', label: 'TikTok' },
  { value: 'whatsapp', label: 'WhatsApp' },
  { value: 'referral', label: 'Referral' },
  { value: 'walk_in', label: 'Walk-in' },
  { value: 'website_form', label: 'Website form' },
  { value: 'linkedin', label: 'LinkedIn' },
  { value: 'field_outreach', label: 'Field outreach' },
  { value: 'other', label: 'Other' },
] as const

const LEAD_STATUS_LABELS: Record<(typeof LEAD_STAGES)[number], string> = {
  new: 'New',
  contacted: 'Contacted',
  qualified: 'Qualified',
  proposal_sent: 'Proposal sent',
  negotiation: 'Negotiation',
  won: 'Won',
  lost: 'Lost',
  dormant: 'Dormant',
}

export const LEAD_STATUSES = LEAD_STAGES.map((value) => ({
  value,
  label: LEAD_STATUS_LABELS[value],
}))

export const LEAD_ACTIVITY_TYPES = [
  { value: 'phone_call', label: 'Phone call' },
  { value: 'whatsapp', label: 'WhatsApp' },
  { value: 'email', label: 'Email' },
  { value: 'meeting', label: 'Meeting' },
  { value: 'site_inspection', label: 'Site inspection' },
  { value: 'proposal_sent', label: 'Proposal sent' },
  { value: 'payment_update', label: 'Payment update' },
  { value: 'internal_note', label: 'Internal note' },
] as const

export const LEAD_ACTIVITY_OUTCOMES = [
  { value: '', label: 'No outcome recorded' },
  { value: 'connected', label: 'Connected' },
  { value: 'no_answer', label: 'No answer' },
  { value: 'interested', label: 'Interested' },
  { value: 'needs_follow_up', label: 'Needs follow-up' },
  { value: 'inspection_booked', label: 'Inspection booked' },
  { value: 'proposal_requested', label: 'Proposal requested' },
  { value: 'payment_discussion', label: 'Payment discussion' },
  { value: 'not_interested', label: 'Not interested' },
] as const

export const LEAD_DIVISIONS = PIPELINE_LEAD_DIVISIONS

export type LeadStatus = (typeof LEAD_STAGES)[number]
export type LeadSource = (typeof LEAD_SOURCES)[number]['value']
export type LeadDivision = (typeof LEAD_DIVISIONS)[number]['value']
export type LeadActivityType = (typeof LEAD_ACTIVITY_TYPES)[number]['value']
export type LeadActivityOutcome = (typeof LEAD_ACTIVITY_OUTCOMES)[number]['value']

export interface LeadRecordDto {
  id: number
  full_name: string
  phone: string
  email: string
  location: string
  division: LeadDivision
  division_display: string
  source: LeadSource
  source_display: string
  campaign_id: number | null
  campaign_name: string | null
  referral_partner_id: number | null
  referral_partner_name: string | null
  branch_id: number | null
  branch_name: string | null
  assigned_to_id: number | null
  assigned_to_name: string | null
  budget_range: string
  estimated_value: string | number
  notes: string
  tags: string[]
  status: LeadStatus
  status_display: string
  score: number
  score_breakdown: Record<string, unknown>
  priority: string
  sla_status: string
  is_sla_breached: boolean
  is_stale: boolean
  first_contact_at: string | null
  last_contact_at: string | null
  first_response_due_at: string | null
  first_response_at: string | null
  next_follow_up_at: string | null
  next_action: string
  created_by_id: number | null
  created_at: string
  updated_at: string
}

export interface LeadActivityDto {
  id: number
  sequence: number
  activity_type: LeadActivityType
  activity_type_display: string
  outcome: LeadActivityOutcome | ''
  outcome_display: string
  note: string
  from_status: string
  to_status: string
  next_action: string
  next_follow_up_at: string | null
  created_by: string | null
  created_at: string
}

export interface LeadAssignmentHistoryDto {
  id: number
  previous_assignee_id: number | null
  previous_assignee_name: string | null
  assignee_id: number | null
  assignee_name: string | null
  actor_id: number | null
  actor_name: string | null
  source: string
  created_at: string
}

export interface LeadListParams {
  search?: string
  status?: string
  division?: string
  source?: string
  campaignId?: string
  assignedToId?: string
  branchId?: string
  priority?: string
  sla?: string
  dateFrom?: string
  dateTo?: string
  limit: number
  offset: number
}

export interface LeadListResponse {
  count: number
  items: LeadRecordDto[]
  limit?: number
  offset?: number
}

export interface LeadCreateInput {
  full_name: string
  phone: string
  email?: string
  location?: string
  division: LeadDivision
  source: LeadSource
  campaign_id?: number | null
  branch_id?: number | null
  assigned_to_id?: number | null
  budget_range?: string
  estimated_value?: number
  notes?: string
  next_follow_up_at?: string | null
  next_action?: string
}

export interface LeadActivityInput {
  activity_type: LeadActivityType
  outcome: LeadActivityOutcome | ''
  note: string
  next_follow_up_at: string | null
  next_action: string
  to_status?: LeadStatus | ''
}

export interface LeadListSearchParams {
  search: string
  filter: 'all' | 'hot' | 'breach' | 'stale' | 'reactivate'
  division: string
  branchId: string
  assignedToId: string
  limit: number
}

export interface LeadControlRowDto {
  id: number
  lead: string
  lead_meta: string
  source: string
  source_display: string
  division: string
  division_display: string
  status: LeadStatus
  status_display: string
  score: number
  priority: string
  stage: string
  stage_label: string
  age_days: number
  next_action: string
  sla_status: 'safe' | 'due_now' | 'breached' | 'completed' | string
  sla_label: string
  owner: string
  actions: Array<{ label: string; action: 'open' | 'contact' | string } | null>
}

export interface LeadControlResponse {
  kpi_cards: Array<{
    key: string
    label: string
    value: number
    display_value?: string | number
    foot: string
    icon?: string
  }>
  rows: LeadControlRowDto[]
  count: number
  filter: LeadListSearchParams['filter']
  scoring_model: Array<{ points: number; name: string; copy: string }>
  qualification_checklist: Array<{ label: string; status: string }>
}

export interface LeadRoutingOptionsDto {
  branches: Array<{ id: number; name: string }>
  assignees: Array<{ id: number; name: string; branch_id: number | null }>
  responders: Array<{ id: number; name: string; branch_id: number | null }>
}

export interface MarketingCampaignOptionDto {
  id: number
  name: string
  status: string
  responder_employee_ids?: number[]
  created_by_employee_id?: number | null
}

function listQuery(params: LeadListParams): string {
  const query = new URLSearchParams({ limit: String(params.limit), offset: String(params.offset) })
  const values: Array<[string, string | undefined]> = [
    ['search', params.search],
    ['status', params.status],
    ['division', params.division],
    ['source', params.source],
    ['campaign_id', params.campaignId],
    ['assigned_to_id', params.assignedToId],
    ['branch_id', params.branchId],
    ['priority', params.priority],
    ['sla', params.sla],
    ['date_from', params.dateFrom],
    ['date_to', params.dateTo],
  ]
  for (const [key, value] of values) if (value) query.set(key, value)
  return query.toString()
}

function controlQuery(params: LeadListSearchParams): string {
  const query = new URLSearchParams({ filter: params.filter, limit: String(params.limit) })
  if (params.search) query.set('search', params.search)
  if (params.division) query.set('division', params.division)
  if (params.branchId) query.set('branch_id', params.branchId)
  if (params.assignedToId) query.set('assigned_to_id', params.assignedToId)
  return query.toString()
}

export const marketingLeadsApi = {
  list: (params: LeadListParams, signal?: AbortSignal) =>
    apiClient.get<LeadListResponse>(`/leads?${listQuery(params)}`, { signal }),
  create: (input: LeadCreateInput) => apiClient.post<LeadRecordDto>('/leads', input),
  createActivity: (leadId: number, input: LeadActivityInput) =>
    apiClient.post(`/leads/${leadId}/activities`, input),
  activities: (leadId: number, signal?: AbortSignal) =>
    apiClient.get<LeadActivityDto[] | { items?: LeadActivityDto[]; results?: LeadActivityDto[] }>(
      `/leads/${leadId}/activities?limit=100&offset=0`,
      { signal },
    ),
  assignmentHistory: (leadId: number, signal?: AbortSignal) =>
    apiClient.get<{ results: LeadAssignmentHistoryDto[] }>(`/leads/${leadId}/assignment-history`, {
      signal,
    }),
  control: (params: LeadListSearchParams, signal?: AbortSignal) =>
    apiClient.get<LeadControlResponse>(`/revenue-execution/lead-control?${controlQuery(params)}`, {
      signal,
    }),
  autoAssign: (branchId?: number) =>
    apiClient.post<{ assigned_count: number; skipped_count: number }>(
      `/revenue-execution/lead-control/auto-assign${branchId ? `?branch_id=${branchId}` : ''}`,
      {},
    ),
  repairNextActions: (branchId?: number) =>
    apiClient.post<{ repaired_count: number; skipped_count: number }>(
      `/revenue-execution/lead-control/repair-next-actions${branchId ? `?branch_id=${branchId}` : ''}`,
      {},
    ),
  routingOptions: (signal?: AbortSignal) =>
    apiClient.get<LeadRoutingOptionsDto>('/marketing-campaigns/lead-routing-options', { signal }),
  campaigns: (signal?: AbortSignal) =>
    apiClient.get<{ items: MarketingCampaignOptionDto[]; count: number }>(
      '/marketing-campaigns?status=active&limit=100&offset=0',
      { signal },
    ),
}
