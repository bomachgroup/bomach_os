import { apiClient } from '@/shared/api/api-client'

export interface PartnerPlacementPage<T> {
  count: number
  limit: number
  offset: number
  items: T[]
}

export interface PartnerPortfolioItem {
  id: number
  code: string | null
  name: string
  email: string
  phone: string
  partner_role: string
  category: string
  status: string
  kyc_status: string
  primary_branch_id: number | null
  primary_branch_name: string
  referred_leads: number
  won_leads: number
  closed_revenue: number | string
  open_tasks: number
  pending_commission: number | string
  paid_commission: number | string
}

export interface PartnerTaskReport {
  id: number
  task_id: number
  task_title: string
  partner_id: number
  partner_name: string
  reach: number
  lead_count: number
  requires_reach: boolean
  requires_lead_count: boolean
  note: string
  status: string
  review_note: string
  reviewed_by_name: string | null
  reviewed_at: string | null
  created_at: string
  evidence: EvidenceFile[]
}

export interface EvidenceFile {
  id: number
  original_filename: string
  content_type: string
  size: number
  created_at: string
  download_url: string
}

export interface PartnerWorkTask {
  id: number
  partner_id: number
  partner_name: string
  partner_email: string
  partner_role: string
  campaign_id: number | null
  campaign_name: string
  partner_type: 'realtor' | 'external_partner'
  title: string
  objective: string
  due_date: string | null
  fee: number | string
  proof_requirement: string
  tracking_url: string
  status: string
  assigned_by_id: number | null
  assigned_by_name: string | null
  requires_reach: boolean
  requires_lead_count: boolean
  report_count: number
  reports: PartnerTaskReport[]
  history: Array<{
    id: number
    event_type: string
    details: Record<string, unknown>
    actor_name: string
    created_at: string
  }>
  created_at: string
  updated_at: string
}

export interface PartnerReferral {
  id: number
  full_name: string
  phone: string
  email: string
  status: string
  status_display: string
  estimated_value: number | string
  branch_id: number | null
  branch_name: string
  partner_id: number | null
  partner_name: string
  campaign_id: number | null
  campaign_name: string
  created_at: string
  next_action: string
  next_follow_up_at: string | null
}

export interface PartnerCommission {
  id: number
  partner_id: number
  partner_name: string
  partner_email: string
  lead_id: number | null
  lead_name: string | null
  amount_basis: number | string
  commission_rate: number | string
  commission_due: number | string
  status: string
  approved_by_name: string | null
  approved_at: string | null
  paid_at: string | null
  payment_reference: string
  note: string
  events: Array<{
    id: number
    from_status: string
    to_status: string
    note: string
    payment_reference: string
    duplicate_reason: string
    actor_name: string
    created_at: string
  }>
  created_at: string
  updated_at: string
}

export interface MediaPlacement {
  id: number
  placement_code: string
  placement_type: string
  placement_type_display: string
  name: string
  vendor: string
  location: string
  ownership: string
  ownership_display: string
  amount_paid: number | string
  start_date: string | null
  end_date: string
  days_remaining: number
  expiry_state: 'active' | 'expiring_soon' | 'expired' | 'archived' | 'cancelled' | string
  status: string
  status_display: string
  campaign_id: number | null
  campaign_name: string
  branch_id: number | null
  branch_name: string
  division: string
  notes: string
  evidence: EvidenceFile[]
  created_at: string
  updated_at: string
}

export interface PlacementChoices {
  placement_types: Array<{ value: string; label: string }>
  ownerships: Array<{ value: string; label: string }>
  statuses: Array<{ value: string; label: string }>
  divisions: Array<{ value: string; label: string }>
  branches: Array<{ id: number; name: string; code: string }>
  campaigns: Array<{ id: number; name: string; branch_id: number | null }>
  expiry_window_days: number
}

export interface PlacementFilters {
  placement_type?: string
  ownership?: string
  status?: string
  campaign_id?: number
  branch_id?: number
  division?: string
  search?: string
  date_from?: string
  date_to?: string
  limit?: number
  offset?: number
}

export interface PartnerTaskInput {
  partner_id: number
  partner_type: 'realtor' | 'external_partner'
  title: string
  objective?: string
  campaign_id?: number | null
  due_date?: string | null
  fee?: number
  proof_requirement?: string
  tracking_url?: string
  requires_reach?: boolean
  requires_lead_count?: boolean
}

export interface PartnerMediaPlacementInput {
  placement_type: string
  name: string
  vendor?: string
  location?: string
  ownership?: string
  amount_paid?: number
  start_date?: string | null
  end_date: string
  status?: string
  campaign_id?: number | null
  branch_id?: number | null
  division?: string
  notes?: string
}

function query<T extends object>(values: T) {
  const params = new URLSearchParams()
  Object.entries(values as Record<string, string | number | undefined>).forEach(([key, value]) => {
    if (value !== undefined && value !== '') params.set(key, String(value))
  })
  return params.toString()
}

function filesForm(files: File[]) {
  const form = new FormData()
  files.forEach((file) => form.append('files', file, file.name))
  return form
}

const operationsBase = '/marketing/partner-operations'

export const partnerPlacementApi = {
  portfolio: (
    input: { search?: string; branch_id?: number; limit?: number; offset?: number },
    signal?: AbortSignal,
  ) =>
    apiClient.get<PartnerPlacementPage<PartnerPortfolioItem>>(
      `${operationsBase}/portfolio?${query(input)}`,
      { signal },
    ),
  tasks: (
    input: {
      partner_id?: number
      status?: string
      search?: string
      limit?: number
      offset?: number
    },
    signal?: AbortSignal,
  ) =>
    apiClient.get<PartnerPlacementPage<PartnerWorkTask>>(
      `${operationsBase}/tasks?${query(input)}`,
      { signal },
    ),
  createTask: (input: PartnerTaskInput) =>
    apiClient.post<PartnerWorkTask>(`${operationsBase}/tasks`, input),
  updateTask: (
    id: number,
    input: Partial<Omit<PartnerTaskInput, 'partner_id' | 'partner_type'>> & { status?: string },
  ) => apiClient.patch<PartnerWorkTask>(`${operationsBase}/tasks/${id}`, input),
  reports: (
    input: {
      partner_id?: number
      task_id?: number
      status?: string
      limit?: number
      offset?: number
    },
    signal?: AbortSignal,
  ) =>
    apiClient.get<PartnerPlacementPage<PartnerTaskReport>>(
      `${operationsBase}/reports?${query(input)}`,
      { signal },
    ),
  reviewReport: (id: number, input: { status: 'approved' | 'rejected'; review_note?: string }) =>
    apiClient.patch<PartnerTaskReport>(`${operationsBase}/reports/${id}/review`, input),
  referrals: (
    input: {
      partner_id?: number
      status?: string
      search?: string
      branch_id?: number
      limit?: number
      offset?: number
    },
    signal?: AbortSignal,
  ) =>
    apiClient.get<PartnerPlacementPage<PartnerReferral>>(
      `${operationsBase}/referrals?${query(input)}`,
      { signal },
    ),
  createReferral: (input: {
    partner_id: number
    full_name: string
    phone: string
    email?: string
    division?: string
    campaign_id?: number | null
    branch_id: number
    assigned_to_id?: number | null
    budget_range?: string
    note?: string
  }) => apiClient.post<PartnerReferral>(`${operationsBase}/referrals`, input),
  commissions: (
    input: { partner_id?: number; status?: string; limit?: number; offset?: number },
    signal?: AbortSignal,
  ) =>
    apiClient.get<PartnerPlacementPage<PartnerCommission>>(
      `${operationsBase}/commissions?${query(input)}`,
      { signal },
    ),
  createCommission: (input: {
    partner_id: number
    lead_id?: number | null
    amount_basis: number
    commission_rate?: number
    commission_due?: number
    note?: string
    duplicate_reason?: string
  }) => apiClient.post<PartnerCommission>(`${operationsBase}/commissions`, input),
  decideCommission: (id: number, action: 'approve' | 'reject', note: string) =>
    apiClient.post<PartnerCommission>(`${operationsBase}/commissions/${id}/${action}`, { note }),
  payCommission: (id: number, input: { payment_reference: string; note?: string }) =>
    apiClient.post<PartnerCommission>(`${operationsBase}/commissions/${id}/paid`, input),
  placementChoices: (signal?: AbortSignal) =>
    apiClient.get<PlacementChoices>(`${operationsBase}/placements/choices`, { signal }),
  placements: (input: PlacementFilters, signal?: AbortSignal) =>
    apiClient.get<PartnerPlacementPage<MediaPlacement>>(
      `${operationsBase}/placements?${query(input)}`,
      { signal },
    ),
  placementDashboard: (input: PlacementFilters, signal?: AbortSignal) =>
    apiClient.get<{
      kpis: {
        total_placements: number
        active_placements: number
        expiring_soon: number
        expired: number
        total_spend: number | string
      }
      expiry_window_days: number
    }>(`${operationsBase}/placements/dashboard?${query(input)}`, { signal }),
  createPlacement: (input: PartnerMediaPlacementInput) =>
    apiClient.post<MediaPlacement>(`${operationsBase}/placements`, input),
  updatePlacement: (id: number, input: Partial<PartnerMediaPlacementInput>) =>
    apiClient.patch<MediaPlacement>(`${operationsBase}/placements/${id}`, input),
  uploadPlacementEvidence: (id: number, files: File[]) =>
    apiClient.post<{ items: EvidenceFile[] }>(
      `${operationsBase}/placements/${id}/evidence`,
      filesForm(files),
    ),
  deletePlacementEvidence: (id: number, evidenceId: number) =>
    apiClient.delete<{ detail: string }>(
      `${operationsBase}/placements/${id}/evidence/${evidenceId}`,
    ),
  exportPlacementsUrl: (input: PlacementFilters) =>
    `${operationsBase}/placements/export?${query(input)}`,
  submitPartnerReport: (
    taskId: number,
    input: { note: string; reach?: number; lead_count?: number; files: File[] },
  ) => {
    const form = filesForm(input.files)
    form.set('note', input.note)
    if (input.reach !== undefined) form.set('reach', String(input.reach))
    if (input.lead_count !== undefined) form.set('lead_count', String(input.lead_count))
    return apiClient.post<PartnerTaskReport>(`/partner/marketing/tasks/${taskId}/reports`, form)
  },
  startPartnerTask: (taskId: number) =>
    apiClient.post<PartnerWorkTask>(`/partner/marketing/tasks/${taskId}/start`),
  partnerTasks: (signal?: AbortSignal) =>
    apiClient.get<PartnerPlacementPage<PartnerWorkTask>>(
      '/partner/marketing/tasks?limit=100&offset=0',
      { signal },
    ),
  partnerTask: (id: number, signal?: AbortSignal) =>
    apiClient.get<PartnerWorkTask>(`/partner/marketing/tasks/${id}`, { signal }),
}

export const partnerPlacementQueryKeys = {
  root: ['marketing', 'partner-placements'] as const,
  portfolio: (scope: string, search: string, branchId?: number) =>
    ['marketing', 'partner-placements', scope, 'portfolio', search, branchId] as const,
  tasks: (scope: string, filters: string) =>
    ['marketing', 'partner-placements', scope, 'tasks', filters] as const,
  reports: (scope: string, filters: string) =>
    ['marketing', 'partner-placements', scope, 'reports', filters] as const,
  referrals: (scope: string, filters: string) =>
    ['marketing', 'partner-placements', scope, 'referrals', filters] as const,
  commissions: (scope: string, filters: string) =>
    ['marketing', 'partner-placements', scope, 'commissions', filters] as const,
  placements: (scope: string, filters: string) =>
    ['marketing', 'partner-placements', scope, 'media', filters] as const,
  placementChoices: (scope: string) =>
    ['marketing', 'partner-placements', scope, 'media-choices'] as const,
  placementDashboard: (scope: string, filters: string) =>
    ['marketing', 'partner-placements', scope, 'media-dashboard', filters] as const,
  partnerTasks: ['partner-workspace', 'marketing-tasks'] as const,
}
