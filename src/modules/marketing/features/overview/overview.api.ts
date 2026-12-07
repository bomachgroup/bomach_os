import { apiClient } from '@/shared/api/api-client'

export interface RevenueCommandKpiDto {
  key: string
  label: string
  value: string | number | null
  display_value: string
  foot: string
}

export interface RevenuePriorityDto {
  id: number
  title: string
  meta: string
  severity: string
  done: boolean
}

export interface RevenueFunnelStageDto {
  stage: string
  name: string
  number: number
  rate_label: string
  drop_label: string
}

export interface RevenueExecutiveRiskDto {
  key: string
  title: string
  copy: string
  route: string
  severity: string
}

export interface RevenueCommandCenterDto {
  date: string
  period: { start: string; end: string }
  hero: {
    commercial_health_score: number | null
    status: 'on_track' | 'at_risk' | 'off_track' | string
    ninety_day_target: string | number | null
    weighted_forecast: string | number
    primary_constraint: string
    executive_review: string
  }
  kpi_cards: RevenueCommandKpiDto[]
  priorities: RevenuePriorityDto[]
  funnel: RevenueFunnelStageDto[]
  executive_risks: RevenueExecutiveRiskDto[]
  team_snapshot: Array<Record<string, unknown>>
  management_rhythm: Array<Record<string, unknown>>
  diagnosis: Array<Record<string, unknown>>
}

export interface RevenueCommandCenterParams {
  period_start: string
  period_end: string
}

export interface SpeedToLeadItemDto {
  lead_id: number
  full_name: string
  source: string
  division: string
  score: number
  priority: string
  sla_status: string
  first_response_due_at: string | null
  assigned_to_name: string | null
  recommended_action: string
}

export interface ActivityScorecardRowDto {
  role: string
  daily_standard: string
  actual: string
  score: number
  manager_focus: string
}

const basePath = '/revenue-execution'

export const marketingOverviewApi = {
  commandCenter: (params: RevenueCommandCenterParams, signal?: AbortSignal) => {
    const query = new URLSearchParams({
      period_start: params.period_start,
      period_end: params.period_end,
    })
    return apiClient.get<RevenueCommandCenterDto>(`${basePath}/command-center?${query}`, {
      signal,
    })
  },
  speedToLeadQueue: (signal?: AbortSignal) =>
    apiClient.get<SpeedToLeadItemDto[]>(`${basePath}/speed-to-lead-queue?limit=20`, { signal }),
  activityScorecard: (signal?: AbortSignal) =>
    apiClient.get<ActivityScorecardRowDto[]>(`${basePath}/activity-scorecard`, { signal }),
  completeAction: (actionId: number) =>
    apiClient.post(`${basePath}/actions/${actionId}/complete`, { completion_note: '' }),
  reopenAction: (actionId: number) => apiClient.post(`${basePath}/actions/${actionId}/reopen`),
}
