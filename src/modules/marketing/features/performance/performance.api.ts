import { apiClient } from '@/shared/api/api-client'

export type RevenueTrackStatus = 'on_track' | 'at_risk' | 'off_track' | 'completed' | string
export type RevenueObjectiveStatus = 'draft' | 'active' | 'completed' | 'archived'

export interface RevenueKeyResultDto {
  id: number
  title: string
  target_value?: string | number
  actual_value?: string | number
  effective_target_value?: string | number
  effective_actual_value?: string | number
  unit?: string
  progress_mode?: string
  weight?: string | number
  status?: string
  track_status?: RevenueTrackStatus
  progress_percentage?: string | number
}

export interface RevenueObjectiveDto {
  id: number
  title: string
  description?: string
  period_start?: string
  period_end?: string
  lifecycle_status?: RevenueObjectiveStatus
  status?: RevenueTrackStatus
  track_status?: RevenueTrackStatus
  progress_percentage?: string | number
  key_results: RevenueKeyResultDto[]
}

export interface RevenueObjectivesResponse {
  counts?: Record<string, number>
  objectives: RevenueObjectiveDto[]
}

export interface RevenueObjectiveInput {
  title: string
  description: string
  period_start: string
  period_end: string
  status: RevenueObjectiveStatus
}

export interface RevenueKeyResultInput {
  title: string
  target_value?: number
  actual_value?: number
  unit?: string
  progress_mode?: 'manual' | 'employee_target' | 'employee_kpi'
  status?: string
  weight: number
}

export interface RevenueForecastResponse {
  period: { start: string; end: string }
  hero: {
    weighted_forecast: string | number
    base_weighted_forecast: string | number
    target: string | number | null
    display_target?: string | null
    target_gap: string | number | null
    display_target_gap?: string | null
    progress_percentage: string | number | null
    scenario: 'conservative' | 'base' | 'stretch'
    scenario_label: string
    target_scope: string
  }
  kpi_cards: Array<{
    key: string
    label: string
    value: string | number | null
    display_value: string
    foot: string
  }>
  quality_controls: Array<{
    key: string
    label: string
    value?: string | number | null
    supported: boolean
    status?: string
    reason?: string
  }>
  division_rows: Array<{
    division: string
    division_label: string
    opportunities: number
    pipeline: string | number
    weighted_forecast: string | number
    display_target_gap: string | null
  }>
  scenario_options: Array<{
    key: 'conservative' | 'base' | 'stretch'
    label: string
    description: string
    active: boolean
  }>
  methodology?: {
    source_label?: string
    status_weights?: Array<{ status: string; label: string; weight: string | number }>
    limitations?: string[]
  }
}

export interface MarketingAnalyticsResponse {
  period: {
    start: string
    end: string
    filters?: Record<string, unknown>
  }
  overview: {
    leads_this_period: number
    revenue_closed: string | number
    avg_deal_value: string | number
    won_deal_count: number
    client_score: number | null
    client_score_status: string
    leads_by_source: Array<{ label: string; count: number; percentage: number }>
    leads_by_division: Array<{ label: string; count: number; percentage: number }>
    weekly_content_output: Array<{
      week_start: string
      week_end: string
      planned: number
      published: number
    }>
    target_vs_actual: Array<{
      id: number
      label: string
      target: string | number
      actual: string | number
      unit: string
      period: string
      progress_pct: number
      status: string
    }>
  }
  lead_analytics: {
    new_leads: number
    contacted: number
    contacted_pct: number
    sla_overdue: number
    won: number
    source_breakdown: Array<{
      label: string
      leads: number
      contacted_pct: number
      converted: number
      estimated_cpl: string | number | null
    }>
  }
  content_analytics: {
    planned: number
    published: number
    compliance_pct: number
    top_platform: { label: string; platform: string; planned: number; published: number } | null
    platforms: Array<{ label: string; platform: string; planned: number; published: number }>
    by_format: Array<{
      label: string
      format: string
      planned: number
      published: number
      avg_reach: number | null
    }>
  }
  revenue: {
    total_closed: string | number
    target: string | number | null
    target_actual_from_reports: string | number | null
    achievement_pct: number | null
    deals_closed: number
    by_division: Array<{
      label: string
      target: string | number | null
      actual: string | number
      gap: string | number | null
      achievement_pct: number | null
      deals_closed: number
    }>
  }
  team_scorecard: Array<{
    employee_id: number
    employee_name: string
    role: string
    leads: number
    contacted_pct: number
    activities: number
    won: number
    score: number
    status: string
  }>
  campaign_summary: {
    total_campaigns: number
    active_campaigns: number
    total_budget: string | number
    total_spend: string | number
    attributed_leads: number
    won_revenue: string | number
    estimated_cpl: string | number | null
    stored_impressions: number
  }
  data_notes: string[]
}

export interface PerformancePeriodParams {
  period_start: string
  period_end: string
}

export interface ForecastParams extends PerformancePeriodParams {
  scenario: 'conservative' | 'base' | 'stretch'
}

function queryString<TParams extends object>(params: TParams): string {
  const search = new URLSearchParams()
  for (const [key, value] of Object.entries(params) as [string, string | number | undefined][]) {
    if (value !== undefined && value !== '') search.set(key, String(value))
  }
  const serialized = search.toString()
  return serialized ? `?${serialized}` : ''
}

export const marketingPerformanceApi = {
  objectives: (params: PerformancePeriodParams, signal?: AbortSignal) =>
    apiClient.get<RevenueObjectivesResponse>(`/revenue-execution/okrs${queryString(params)}`, {
      signal,
    }),
  createObjective: (payload: RevenueObjectiveInput) =>
    apiClient.post<RevenueObjectiveDto>('/revenue-execution/okrs', payload),
  updateObjective: (id: number, payload: Partial<RevenueObjectiveInput>) =>
    apiClient.patch<RevenueObjectiveDto>(`/revenue-execution/okrs/${id}`, payload),
  createKeyResult: (objectiveId: number, payload: RevenueKeyResultInput) =>
    apiClient.post<RevenueKeyResultDto>(
      `/revenue-execution/okrs/${objectiveId}/key-results`,
      payload,
    ),
  updateKeyResult: (id: number, payload: Partial<RevenueKeyResultInput>) =>
    apiClient.patch<RevenueKeyResultDto>(`/revenue-execution/okrs/key-results/${id}`, payload),
  forecast: (params: ForecastParams, signal?: AbortSignal) =>
    apiClient.get<RevenueForecastResponse>(`/revenue-execution/forecast${queryString(params)}`, {
      signal,
    }),
  exportForecast: (params: ForecastParams, signal?: AbortSignal) =>
    apiClient.getWithHeaders<string>(`/revenue-execution/forecast/export${queryString(params)}`, {
      signal,
      headers: { Accept: 'text/csv' },
    }),
  analytics: (params: PerformancePeriodParams, signal?: AbortSignal) =>
    apiClient.get<MarketingAnalyticsResponse>(`/marketing/analytics${queryString(params)}`, {
      signal,
    }),
}
