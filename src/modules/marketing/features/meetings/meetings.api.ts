import { apiClient } from '@/shared/api/api-client'

export interface MarketingMeeting {
  id: number
  meeting_context_id: number
  meeting_id: string
  title: string
  agenda: string
  meeting_date: string
  meeting_time: string
  duration_minutes: number
  status: string
  location_type: string
  location: string
  organizer_id: number
  organizer_name: string
  attendee_count: number
  attendees?: Array<{ user_id: number; full_name: string; email: string }>
  notes: string
  campaign_id: number | null
  campaign_name: string
  branch_id: number | null
  branch_name: string
  meeting_type: string
  facilitator: string
  recorder: string
  expected_outcome: string
  open_action_count: number
  decision_count: number
  actions?: MeetingAction[]
  decisions?: MeetingDecision[]
  history?: MeetingEvent[]
}

export interface MeetingAction {
  id: number
  meeting_id: number
  meeting_title: string
  title: string
  description: string
  owner_id: number | null
  owner_name: string
  due_date: string | null
  status: string
  priority: string
}

export interface MeetingDecision {
  id: number
  meeting_id: number | null
  meeting_title: string
  campaign_name: string
  decision_date: string
  decision: string
  owner: string
  approver: string
  reason: string
}

export interface MeetingEvent {
  id: number
  event_type: string
  actor_name: string
  details: Record<string, unknown>
  created_at: string
  action_id: number | null
}

export interface MeetingsResponse {
  kpis: {
    total_meetings: number
    upcoming_meetings: number
    completed_meetings: number
    open_action_items: number
    decisions_recorded: number
  }
  meetings: MarketingMeeting[]
  open_actions: MeetingAction[]
  decision_register: MeetingDecision[]
  branches: Array<{ id: number; name: string }>
  campaigns: Array<{ id: number; name: string; branch_id: number | null }>
  staff: Array<{ id: number; employee_id: number; name: string; branch_id: number | null }>
  meeting_types: Array<{ value: string; label: string }>
  status_choices: Array<{ value: string; label: string }>
}

function query(values: Record<string, string | number | undefined>) {
  const params = new URLSearchParams()
  Object.entries(values).forEach(([key, value]) => {
    if (value !== undefined && value !== '') params.set(key, String(value))
  })
  return params.toString()
}

export const marketingMeetingsApi = {
  list: (filters: { status: string; branchId: string; search: string }, signal?: AbortSignal) => {
    const params = query({
      status: filters.status === 'all' ? undefined : filters.status,
      branch_id: filters.branchId === 'all' ? undefined : filters.branchId,
      search: filters.search,
    })
    return apiClient.get<MeetingsResponse>(`/marketing/meetings?${params}`, { signal })
  },
  detail: (id: number, signal?: AbortSignal) =>
    apiClient.get<MarketingMeeting>(`/marketing/meetings/${id}`, { signal }),
  create: (input: Record<string, unknown>) =>
    apiClient.post<MarketingMeeting>('/marketing/meetings', input),
  update: (id: number, input: Record<string, unknown>) =>
    apiClient.patch<MarketingMeeting>(`/marketing/meetings/${id}`, input),
  createAction: (id: number, input: Record<string, unknown>) =>
    apiClient.post<MeetingAction>(`/marketing/meetings/${id}/actions`, input),
  updateAction: (id: number, input: Record<string, unknown>) =>
    apiClient.patch<MeetingAction>(`/marketing/meetings/actions/${id}`, input),
  createDecision: (id: number, input: Record<string, unknown>) =>
    apiClient.post<MeetingDecision>(`/marketing/meetings/${id}/decisions`, input),
}
