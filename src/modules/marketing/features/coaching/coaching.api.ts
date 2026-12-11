import { apiClient } from '@/shared/api/api-client'

export const COACHING_SESSION_TYPES = [
  { value: 'one_on_one', label: 'One-on-one' },
  { value: 'call_review', label: 'Call review' },
  { value: 'role_play', label: 'Role play' },
  { value: 'group', label: 'Group session' },
] as const

export const COACHING_SESSION_STATUSES = [
  { value: 'scheduled', label: 'Scheduled' },
  { value: 'completed', label: 'Completed' },
  { value: 'cancelled', label: 'Cancelled' },
] as const

export const COACHING_SKILL_AREAS = [
  { value: 'discovery', label: 'Discovery' },
  { value: 'qualification', label: 'Qualification' },
  { value: 'objections', label: 'Objections' },
  { value: 'proposal', label: 'Proposal' },
  { value: 'closing', label: 'Closing' },
] as const

export interface CoachingSession {
  id: number
  employee_id: number | null
  employee_name: string
  session_type: string
  session_type_display: string
  focus: string
  scheduled_at: string | null
  status: 'scheduled' | 'completed' | 'cancelled'
  status_display: string
  notes: string
  created_at: string | null
  updated_at: string | null
}

export interface CoachingKpis {
  weekly_1on1_coverage_pct: number
  call_reviews_count: number
  roleplay_completion_pct: number
  certified_playbooks_count: number
  team_members_at_skill_benchmark: number
  active_employee_count: number
}

export interface CoachingSkillMatrixRow {
  employee_id: number | null
  employee_name: string
  scores: Record<string, number | null>
  period: string
}

export interface CoachingDrill {
  id: number
  title: string
  description: string
  division: string
  division_display: string
  duration_minutes: number
  is_active: boolean
  created_at: string | null
  updated_at: string | null
}

export interface CoachingStaffOption {
  id: number
  full_name: string
  designation: string
  branch_name: string | null
}

export interface CoachingSessionParams {
  employeeId: string
  status: string
  periodStart: string
  periodEnd: string
}

const basePath = '/marketing/coaching'

function query(params: Record<string, string>) {
  const values = new URLSearchParams()
  Object.entries(params).forEach(([key, value]) => {
    if (value) values.set(key, value)
  })
  return values.toString()
}

export const coachingApi = {
  sessions: (params: CoachingSessionParams, signal?: AbortSignal) =>
    apiClient.get<CoachingSession[]>(
      `${basePath}/sessions?${query({
        employee_id: params.employeeId,
        status: params.status,
        period_start: params.periodStart,
        period_end: params.periodEnd,
      })}`,
      { signal },
    ),
  kpis: (period: string, signal?: AbortSignal) =>
    apiClient.get<CoachingKpis>(`${basePath}/kpis?${query({ period })}`, { signal }),
  skills: (period: string, signal?: AbortSignal) =>
    apiClient.get<CoachingSkillMatrixRow[]>(`${basePath}/skill-matrix?${query({ period })}`, {
      signal,
    }),
  drills: (signal?: AbortSignal) =>
    apiClient.get<CoachingDrill[]>(`${basePath}/drills?active_only=true`, { signal }),
  staff: (signal?: AbortSignal) =>
    apiClient.get<CoachingStaffOption[]>(`${basePath}/staff`, { signal }),
  createSession: (input: {
    employee_id: number | null
    session_type: string
    focus: string
    scheduled_at: string
    status: 'scheduled'
    notes: string
  }) => apiClient.post<CoachingSession>(`${basePath}/sessions`, input),
  updateSession: (
    id: number,
    input: Partial<
      Pick<
        CoachingSession,
        'status' | 'notes' | 'focus' | 'scheduled_at' | 'employee_id' | 'session_type'
      >
    >,
  ) => apiClient.patch<CoachingSession>(`${basePath}/sessions/${id}`, input),
  deleteSession: (id: number) =>
    apiClient.delete<{ deleted: boolean }>(`${basePath}/sessions/${id}`),
  recordScore: (input: {
    employee_id: number
    skill_area: string
    score: number
    period: string
  }) => apiClient.post(`${basePath}/skill-scores`, input),
  createDrill: (input: {
    title: string
    description: string
    division: string
    duration_minutes: number
  }) => apiClient.post<CoachingDrill>(`${basePath}/drills`, input),
}
