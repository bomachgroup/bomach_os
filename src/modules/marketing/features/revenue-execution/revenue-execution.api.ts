import { apiClient } from '@/shared/api/api-client'

export interface RevenueExecutionBranch {
  id: number
  branch_name: string
  branch_id: string
}

export interface RevenueExecutionScope {
  scope: 'company' | 'branches'
  branches: RevenueExecutionBranch[]
  default_branch_id: number | null
}

export interface RevenueExecutionStaffChoice {
  id: number
  name: string
  branch_id: number | null
  branch_name: string | null
  role_name: string | null
}

export interface DailyActionTemplate {
  id: number
  title: string
  description: string
  default_owner_id: number | null
  default_owner_name: string | null
  branch_id: number | null
  branch_name: string | null
  severity: 'critical' | 'warning' | 'success'
  is_active: boolean
  sort_order: number
}

export interface DailyAction {
  id: number
  day_id: number
  template_id: number | null
  turnaround_action_id: number | null
  turnaround_action_title: string | null
  turnaround_action_status: string | null
  title: string
  description: string
  owner_id: number | null
  owner_name: string | null
  severity: 'critical' | 'warning' | 'success'
  status: 'open' | 'completed'
  due_at: string | null
  completed_at: string | null
  completed_by_id: number | null
  completed_by_name: string | null
  completion_note: string
  sort_order: number
}

export interface DailyExecutionDay {
  id: number
  date: string
  branch_id: number | null
  branch_name: string | null
  opened_by_id: number | null
  opened_by_name: string | null
  opened_at: string
  completion_pct: number
  actions: DailyAction[]
}

export interface DailyExecutionSummary {
  date: string
  completion_pct: number
  total_actions: number
  completed_actions: number
  open_actions: number
  sla_breaches: number
  hot_opportunities: number
  next_actions_due: number
}

export interface MonthlyExecutionSummary {
  month: string
  total_days: number
  fully_completed_days: number
  average_completion_pct: number
  open_actions: number
  completed_actions: number
}

export interface SpeedToLeadQueueItem {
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

export interface ActivityScorecardRow {
  role: string
  daily_standard: string
  actual: string
  score: number
  manager_focus: string
}

export interface ActionTransitionEvent {
  id: number
  transition: 'completed' | 'reopened'
  actor_id: number | null
  actor_name: string
  note: string
  happened_at: string
}

export interface TurnaroundAction {
  id: number
  plan_id: number
  phase: 'stabilise' | 'standardise' | 'scale'
  phase_display: string
  title: string
  owner_text: string
  owner_id: number | null
  owner_name: string | null
  week_start: number
  week_end: number
  week_label: string
  status: 'open' | 'completed'
  completed_at: string | null
  completed_by_id: number | null
  completed_by_name: string | null
  completion_note: string
  sort_order: number
}

export interface TurnaroundPlan {
  id: number
  name: string
  start_date: string
  end_date: string
  status: 'draft' | 'active' | 'closed' | 'archived'
  branch_id: number | null
  branch_name: string | null
  primary_owner_id: number | null
  primary_owner_name: string | null
  total_actions: number
  completed_actions: number
  open_actions: number
  completion_pct: number
  current_phase: string
  created_at: string
  updated_at: string
}

export interface TurnaroundPlanDetail {
  plan: TurnaroundPlan
  kpis: Array<{ label: string; value: string; foot: string }>
  roadmap: Array<{
    phase: string
    title: string
    period: string
    total_actions: number
    completed_actions: number
    completion_pct: number
    actions: TurnaroundAction[]
  }>
  performance_contracts: Array<{
    role: string
    outcome_metrics: string
    minimum_operating_standard: string
  }>
  governance_rules: Array<{ sequence: number; rule: string }>
  evidence: Array<{ source: string; title: string; description: string; url: string }>
}

export interface TurnaroundPlanInput {
  name: string
  start_date: string
  end_date?: string
  branch_id: number | null
  primary_owner_id?: number | null
}

function query(values: Record<string, string | number | null | undefined>): string {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(values)) {
    if (value !== undefined && value !== null && value !== '') params.set(key, String(value))
  }
  const serialized = params.toString()
  return serialized ? `?${serialized}` : ''
}

function scopeQuery(branchId: number | null): string {
  return branchId === null ? '' : query({ branch_id: branchId })
}

export const revenueExecutionApi = {
  scope: (signal?: AbortSignal) =>
    apiClient.get<RevenueExecutionScope>('/revenue-execution/scope', { signal }),
  staffChoices: (branchId: number | null, signal?: AbortSignal) =>
    apiClient.get<RevenueExecutionStaffChoice[]>(
      `/revenue-execution/staff-choices${scopeQuery(branchId)}`,
      { signal },
    ),
  templates: (branchId: number | null, signal?: AbortSignal) =>
    apiClient.get<DailyActionTemplate[]>(
      `/revenue-execution/action-templates${scopeQuery(branchId)}`,
      { signal },
    ),
  createTemplate: (input: Partial<DailyActionTemplate>) =>
    apiClient.post<DailyActionTemplate>('/revenue-execution/action-templates', input),
  updateTemplate: (id: number, input: Partial<DailyActionTemplate>) =>
    apiClient.patch<DailyActionTemplate>(`/revenue-execution/action-templates/${id}`, input),
  day: (date: string, branchId: number | null, signal?: AbortSignal) =>
    apiClient.get<DailyExecutionDay>(`/revenue-execution/days/${date}${scopeQuery(branchId)}`, {
      signal,
    }),
  openDay: (date: string, branchId: number | null, forceRebuild = false) =>
    apiClient.post<DailyExecutionDay>('/revenue-execution/days/open', {
      date,
      branch_id: branchId,
      force_rebuild: forceRebuild,
    }),
  summary: (date: string, branchId: number | null, signal?: AbortSignal) =>
    apiClient.get<DailyExecutionSummary>(
      `/revenue-execution/summary${query({ date, branch_id: branchId })}`,
      { signal },
    ),
  monthlySummary: (month: string, branchId: number | null, signal?: AbortSignal) =>
    apiClient.get<MonthlyExecutionSummary>(
      `/revenue-execution/monthly-summary${query({ month, branch_id: branchId })}`,
      { signal },
    ),
  speedToLead: (branchId: number | null, signal?: AbortSignal) =>
    apiClient.get<SpeedToLeadQueueItem[]>(
      `/revenue-execution/speed-to-lead-queue${scopeQuery(branchId)}`,
      { signal },
    ),
  activityScorecard: (date: string, branchId: number | null, signal?: AbortSignal) =>
    apiClient.get<ActivityScorecardRow[]>(
      `/revenue-execution/activity-scorecard${query({ date, branch_id: branchId })}`,
      { signal },
    ),
  updateDailyAction: (
    id: number,
    input: Partial<DailyAction> & { turnaround_action_id?: number | null },
  ) => apiClient.patch<DailyAction>(`/revenue-execution/actions/${id}`, input),
  completeDailyAction: (id: number, completionNote: string) =>
    apiClient.post<DailyAction>(`/revenue-execution/actions/${id}/complete`, {
      completion_note: completionNote,
    }),
  reopenDailyAction: (id: number, note: string) =>
    apiClient.post<DailyAction>(`/revenue-execution/actions/${id}/reopen`, { note }),
  dailyActionHistory: (id: number, signal?: AbortSignal) =>
    apiClient.get<ActionTransitionEvent[]>(`/revenue-execution/actions/${id}/history`, { signal }),
  plans: (branchId: number | null, signal?: AbortSignal) =>
    apiClient.get<TurnaroundPlan[]>(`/revenue-execution/turnaround/plans${scopeQuery(branchId)}`, {
      signal,
    }),
  plan: (id: number, signal?: AbortSignal) =>
    apiClient.get<TurnaroundPlanDetail>(`/revenue-execution/turnaround/plans/${id}`, { signal }),
  activePlan: (branchId: number | null, signal?: AbortSignal) =>
    apiClient.get<TurnaroundPlanDetail>(
      `/revenue-execution/turnaround/plans/active${scopeQuery(branchId)}`,
      { signal },
    ),
  createPlan: (input: TurnaroundPlanInput) =>
    apiClient.post<TurnaroundPlan>('/revenue-execution/turnaround/plans', input),
  updatePlan: (id: number, input: Partial<TurnaroundPlanInput>) =>
    apiClient.patch<TurnaroundPlan>(`/revenue-execution/turnaround/plans/${id}`, input),
  activatePlan: (id: number) =>
    apiClient.post<TurnaroundPlan>(`/revenue-execution/turnaround/plans/${id}/activate`, {}),
  closePlan: (id: number) =>
    apiClient.post<TurnaroundPlan>(`/revenue-execution/turnaround/plans/${id}/close`, {}),
  updateTurnaroundAction: (id: number, input: Record<string, unknown>) =>
    apiClient.patch<TurnaroundAction>(`/revenue-execution/turnaround/actions/${id}`, input),
  completeTurnaroundAction: (id: number, completionNote: string) =>
    apiClient.post<TurnaroundAction>(`/revenue-execution/turnaround/actions/${id}/complete`, {
      completion_note: completionNote,
    }),
  reopenTurnaroundAction: (id: number, note: string) =>
    apiClient.post<TurnaroundAction>(`/revenue-execution/turnaround/actions/${id}/reopen`, {
      note,
    }),
  turnaroundActionHistory: (id: number, signal?: AbortSignal) =>
    apiClient.get<ActionTransitionEvent[]>(`/revenue-execution/turnaround/actions/${id}/history`, {
      signal,
    }),
  exportPlan: (id: number, signal?: AbortSignal) =>
    apiClient.getWithHeaders<string>(`/revenue-execution/turnaround/plans/${id}/export`, {
      signal,
      headers: { Accept: 'text/csv' },
    }),
}
