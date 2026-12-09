import { apiClient } from '@/shared/api/api-client'

export interface CampaignMetricsDto {
  lead_count: number
  qualified_count: number
  won_count: number
  pipeline_value: string | number
  estimated_won_revenue: string | number
  cpl: string | number | null
  qualified_rate: number
  conversion_rate: number
  estimated_roas: string | number
  days_left: number | null
}

export interface CampaignDto {
  id: number
  name: string
  description: string | null
  status: 'active' | 'paused' | 'completed' | 'draft' | string
  channel: string
  division: string
  branch_id: number | null
  branch_name: string | null
  impressions: number
  ctr: string | number
  roi: string | number
  clicks: number
  budget_allocated: string | number
  budget_spent: string | number
  budget_remaining: string | number
  budget_utilization_percentage: number
  is_over_budget: boolean
  start_date: string | null
  end_date: string | null
  created_at: string
  updated_at: string
  metrics?: CampaignMetricsDto
}

export interface CampaignPanelDto {
  period: { start: string; end: string }
  filters: Record<string, string | number | null>
  kpis: {
    total_campaigns: number
    active_campaigns: number
    total_budget: string | number
    total_spend: string | number
    attributed_leads: number
    qualified_leads: number
    won_leads: number
    estimated_won_revenue: string | number
    avg_budget_utilization_pct: number
  }
  campaigns: CampaignDto[]
  data_notes: string[]
}

export interface CampaignRequestDto {
  id: number
  title: string
  requester_name: string
  department: string
  division: string
  branch_id: number | null
  branch_name: string
  needed_by: string | null
  priority: string
  proposed_budget: string | number
  problem: string
  audience: string
  product: string
  expected_outcome: string
  context: string
  status: string
  review_note: string
  converted_campaign_id: number | null
  created_at: string
}

export interface CampaignRoutingOptionsDto {
  branches: Array<{ id: number; name: string }>
  responders: Array<{ id: number; name: string; branch_id: number | null }>
  assignees: Array<{ id: number; name: string; branch_id: number | null }>
}

export interface CampaignPublicPageDto {
  id: number
  campaign_id: number
  campaign_name: string
  slug: string
  eyebrow: string
  headline: string
  subheadline: string
  description: string
  location: string
  plot_size_sqm: number
  standard_price: string | number
  promotion_price: string | number
  promotion_limit: number
  bonus_blocks: number
  bonus_text: string
  hero_image_url: string
  social_title: string
  social_description: string
  social_image_url: string
  contact_phone: string
  contact_whatsapp: string
  proximity: string[]
  features: string[]
  lead_form_id: number | null
  lead_form_name: string | null
  lead_form_status: string | null
  claims_verified: boolean
  published: boolean
  updated_at: string
}

export interface CampaignLeadFormQuestionDto {
  id?: number
  key: string
  label: string
  field_type: string
  required: boolean
  options: Array<string | { value: string; label: string }>
  help_text: string
  placeholder: string
  sort_order: number
  is_active: boolean
}

export interface CampaignLeadFormDto {
  id: number
  campaign_id: number
  campaign_name: string
  name: string
  public_key: string
  source: string
  status: 'draft' | 'active' | 'paused' | 'archived' | string
  questions: CampaignLeadFormQuestionDto[]
  created_by_id?: number | null
  created_at?: string
  updated_at?: string
}

export interface CampaignSubmissionDto {
  id: number
  form_id: number
  form_name: string
  lead_id: number
  full_name: string
  phone: string
  email: string
  location: string
  status: string
  assigned_to_id: number | null
  assigned_to_name: string | null
  answers: Record<string, unknown>
  possible_duplicate_of: number | null
  submitted_at: string
}

export interface CampaignAssignmentHistoryDto {
  id: number
  previous_assignee_id: number | null
  previous_assignee_name: string | null
  assignee_id: number | null
  assignee_name: string | null
  actor_id: number | null
  actor_name: string
  source: string
  created_at: string
}

export interface CampaignWorkspaceDto {
  campaign: CampaignDto & {
    created_by_name?: string | null
    responder_names?: string[]
    auto_assign_leads?: boolean
  }
  performance: CampaignMetricsDto & {
    lead_status_breakdown: Array<{ status: string; count: number }>
    funnel_stage_breakdown: Array<{ stage: string; count: number }>
    recent_leads: Array<{
      id: number
      full_name: string
      division: string
      source: string
      status: string
      estimated_value: string | number
      assigned_to_name: string | null
      created_at: string
    }>
  }
  budget: {
    budget_allocated: string | number
    stored_campaign_spend: string | number
    workspace_committed: string | number
    workspace_paid: string | number
    effective_spend: string | number
    remaining_against_committed: string | number
    variance_against_committed: string | number
    utilization_pct: number
    expenses: Array<Record<string, unknown>>
  }
  source_request: CampaignRequestDto | null
  tasks: {
    summary: { total: number; open: number; done: number }
    items: Array<Record<string, unknown>>
  }
  updates: Array<Record<string, unknown>>
  assets: { summary: { total: number; pending: number }; items: Array<Record<string, unknown>> }
  risks: { summary: { total: number; open: number }; items: Array<Record<string, unknown>> }
  decisions: Array<Record<string, unknown>>
  post_analysis: Record<string, unknown> | null
  activity_feed: Array<Record<string, unknown>>
}

export interface CampaignListParams {
  period_start?: string
  period_end?: string
  status?: string
  channel?: string
  division?: string
  search?: string
  limit?: number
}

function queryString(params: object): string {
  const search = new URLSearchParams()
  Object.entries(params).forEach(([key, value]) => {
    if (
      (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') &&
      value !== ''
    ) {
      search.set(key, String(value))
    }
  })
  const result = search.toString()
  return result ? `?${result}` : ''
}

const basePath = '/marketing-campaigns'

export const marketingCampaignsApi = {
  panel: (params: CampaignListParams, signal?: AbortSignal) =>
    apiClient.get<CampaignPanelDto>(`${basePath}/panel${queryString(params)}`, { signal }),
  requests: (params: { status?: string; search?: string }, signal?: AbortSignal) =>
    apiClient.get<{ results: CampaignRequestDto[] }>(`${basePath}/requests${queryString(params)}`, {
      signal,
    }),
  routingOptions: (signal?: AbortSignal) =>
    apiClient.get<CampaignRoutingOptionsDto>(`${basePath}/lead-routing-options`, { signal }),
  getCampaign: (campaignId: number, signal?: AbortSignal) =>
    apiClient.get<
      CampaignDto & {
        responder_employee_ids?: number[]
        responder_names?: string[]
        auto_assign_leads?: boolean
        created_by_employee_id?: number | null
        created_by_name?: string | null
      }
    >(`${basePath}/${campaignId}`, { signal }),
  publicPage: (campaignId: number, signal?: AbortSignal) =>
    apiClient.get<CampaignPublicPageDto>(`${basePath}/${campaignId}/public-page`, { signal }),
  createPublicPage: (campaignId: number, payload: Partial<CampaignPublicPageDto>) =>
    apiClient.post<CampaignPublicPageDto>(`${basePath}/${campaignId}/public-page`, payload),
  updatePublicPage: (campaignId: number, payload: Partial<CampaignPublicPageDto>) =>
    apiClient.patch<CampaignPublicPageDto>(`${basePath}/${campaignId}/public-page`, payload),
  deletePublicPage: (campaignId: number) =>
    apiClient.delete<{ detail: string }>(`${basePath}/${campaignId}/public-page`),
  leadForms: (campaignId: number, signal?: AbortSignal) =>
    apiClient.get<CampaignLeadFormDto[]>(`${basePath}/${campaignId}/lead-forms`, { signal }),
  createLeadForm: (
    campaignId: number,
    payload: {
      name: string
      source?: string
      status?: string
      questions: CampaignLeadFormQuestionDto[]
    },
  ) => apiClient.post<CampaignLeadFormDto>(`${basePath}/${campaignId}/lead-forms`, payload),
  updateLeadForm: (
    campaignId: number,
    formId: number,
    payload: { name?: string; status?: string; questions?: CampaignLeadFormQuestionDto[] },
  ) =>
    apiClient.patch<CampaignLeadFormDto>(`${basePath}/${campaignId}/lead-forms/${formId}`, payload),
  submissions: (
    campaignId: number,
    formId: number,
    params: {
      limit?: number
      offset?: number
      search?: string
      status?: string
      possible_duplicate?: boolean
    },
    signal?: AbortSignal,
  ) =>
    apiClient.get<{ count: number; items: CampaignSubmissionDto[] }>(
      `${basePath}/${campaignId}/lead-forms/${formId}/submissions${queryString(params)}`,
      { signal },
    ),
  assignSubmission: (
    campaignId: number,
    formId: number,
    submissionId: number,
    assignedToId: number | null,
  ) =>
    apiClient.patch<CampaignSubmissionDto>(
      `${basePath}/${campaignId}/lead-forms/${formId}/submissions/${submissionId}/assign`,
      { assigned_to_id: assignedToId },
    ),
  submissionAssignmentHistory: (
    campaignId: number,
    formId: number,
    submissionId: number,
    signal?: AbortSignal,
  ) =>
    apiClient.get<{ results: CampaignAssignmentHistoryDto[] }>(
      `${basePath}/${campaignId}/lead-forms/${formId}/submissions/${submissionId}/assignment-history`,
      { signal },
    ),
  workspace: (campaignId: number, signal?: AbortSignal) =>
    apiClient.get<CampaignWorkspaceDto>(`${basePath}/${campaignId}/workspace`, { signal }),
  create: (payload: Record<string, unknown>) => apiClient.post<CampaignDto>(basePath, payload),
  update: (campaignId: number, payload: Record<string, unknown>) =>
    apiClient.put<CampaignDto>(`${basePath}/${campaignId}`, payload),
  delete: (campaignId: number) => apiClient.delete<{ detail: string }>(`${basePath}/${campaignId}`),
  createRequest: (payload: Record<string, unknown>) =>
    apiClient.post<CampaignRequestDto>(`${basePath}/requests`, payload),
  updateRequest: (requestId: number, payload: Record<string, unknown>) =>
    apiClient.patch<CampaignRequestDto>(`${basePath}/requests/${requestId}`, payload),
  convertRequest: (requestId: number, payload: Record<string, unknown>) =>
    apiClient.post<{ request: CampaignRequestDto; campaign: CampaignDto }>(
      `${basePath}/requests/${requestId}/convert`,
      payload,
    ),
  createTask: (campaignId: number, payload: Record<string, unknown>) =>
    apiClient.post<Record<string, unknown>>(`${basePath}/${campaignId}/tasks`, payload),
  updateTask: (taskId: number, payload: Record<string, unknown>) =>
    apiClient.patch<Record<string, unknown>>(`${basePath}/tasks/${taskId}`, payload),
  createUpdate: (campaignId: number, payload: Record<string, unknown>) =>
    apiClient.post<Record<string, unknown>>(`${basePath}/${campaignId}/updates`, payload),
  createExpense: (campaignId: number, payload: Record<string, unknown>) =>
    apiClient.post<Record<string, unknown>>(`${basePath}/${campaignId}/expenses`, payload),
  createAsset: (campaignId: number, payload: Record<string, unknown>) =>
    apiClient.post<Record<string, unknown>>(`${basePath}/${campaignId}/assets`, payload),
  createRisk: (campaignId: number, payload: Record<string, unknown>) =>
    apiClient.post<Record<string, unknown>>(`${basePath}/${campaignId}/risks`, payload),
  createDecision: (campaignId: number, payload: Record<string, unknown>) =>
    apiClient.post<Record<string, unknown>>(`${basePath}/${campaignId}/decisions`, payload),
  savePostAnalysis: (campaignId: number, payload: Record<string, unknown>) =>
    apiClient.put<Record<string, unknown>>(`${basePath}/${campaignId}/post-analysis`, payload),
}
