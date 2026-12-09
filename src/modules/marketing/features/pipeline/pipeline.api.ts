import { apiClient } from '@/shared/api/api-client'

export const LEAD_STAGES = [
  'new',
  'contacted',
  'qualified',
  'proposal_sent',
  'negotiation',
  'dormant',
  'won',
  'lost',
] as const

export type LeadStage = (typeof LEAD_STAGES)[number]

export const LEAD_DIVISIONS = [
  { value: 'real_estate', label: 'Real Estate' },
  { value: 'engineering', label: 'Engineering' },
  { value: 'surveying', label: 'Land Surveying' },
  { value: 'benji', label: 'Benji' },
  { value: 'ict', label: 'ICT / Tech' },
  { value: 'agriculture', label: 'Agriculture' },
] as const

export interface PipelineSearchParams {
  division: string
  q: string
  priority: string
  sla: string
  dateFrom: string
  dateTo: string
}

export interface LeadPipelineCardDto {
  id: number
  lead: string
  division: string
  division_label: string
  source: string
  source_label: string
  referral_partner_id: number | null
  referral_partner_name: string | null
  status: LeadStage
  status_label: string
  estimated_value: string | number
  priority: string
  sla_status: string
  is_sla_breached: boolean
  is_stale: boolean
  owner: string
  next_action: string
  next_follow_up_at: string | null
  created_at: string
  updated_at: string
}

export interface LeadPipelineColumnDto {
  status: LeadStage
  label: string
  count: number
  total_estimated_value: string | number
  cards: LeadPipelineCardDto[]
}

export interface LeadPipelineDto {
  filters: Record<string, string | number | null>
  summary: {
    total_leads: number
    overdue_count: number
    sla_breach_count: number
    stale_count: number
    active_pipeline_value: string | number
    won_count: number
    conversion_rate: number
  }
  columns: LeadPipelineColumnDto[]
}

export interface LeadActivityDto {
  id: number
  sequence: number
  activity_type: string
  activity_type_display: string
  outcome: string
  outcome_display: string
  note: string
  from_status: string
  to_status: string
  next_action: string
  next_follow_up_at: string | null
  created_by: string | null
  created_at: string
}

export interface LeadActivityRecordDto {
  lead_id: number
  id: number
  sequence: number
  activity_type: string
  activity_type_display: string
  outcome: string
  outcome_display: string
  note: string
  next_follow_up_at: string | null
  next_action: string
  from_status: string
  from_status_display: string | null
  to_status: string
  to_status_display: string | null
  created_by_id: number | null
  created_by_name: string | null
  created_at: string
  updated_at: string
}

export interface LeadDetailDto {
  lead: {
    id: number
    full_name: string
    phone: string
    email: string
    location: string
    division: string
    division_label: string
    source: string
    source_label: string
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
    status: LeadStage
    status_label: string
    score: number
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
    created_at: string
    updated_at: string
  }
  activity_timeline: LeadActivityDto[]
}

export interface LeadActivityInput {
  activity_type: string
  outcome: string
  note: string
  next_follow_up_at: string | null
  next_action: string
}

function pipelineQuery(params: PipelineSearchParams): string {
  const query = new URLSearchParams()
  if (params.division) query.set('division', params.division)
  if (params.q) query.set('search', params.q)
  if (params.priority) query.set('priority', params.priority)
  if (params.sla) query.set('sla', params.sla)
  if (params.dateFrom) query.set('date_from', params.dateFrom)
  if (params.dateTo) query.set('date_to', params.dateTo)
  return query.toString()
}

export const marketingPipelineApi = {
  pipeline: (params: PipelineSearchParams, signal?: AbortSignal) => {
    const query = pipelineQuery(params)
    return apiClient.get<LeadPipelineDto>(`/leads/pipeline${query ? `?${query}` : ''}`, {
      signal,
    })
  },
  detail: (leadId: number, signal?: AbortSignal) =>
    apiClient.get<LeadDetailDto>(`/leads/pipeline/${leadId}`, { signal }),
  updateStatus: (leadId: number, status: LeadStage) =>
    apiClient.patch<unknown>(`/leads/${leadId}/status`, { status }),
  createActivity: (leadId: number, input: LeadActivityInput) =>
    apiClient.post<LeadActivityRecordDto>(`/leads/${leadId}/activities`, input),
}
