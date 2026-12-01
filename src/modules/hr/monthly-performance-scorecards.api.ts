import { apiClient } from '@/shared/api/api-client'

export interface PerformanceCycle {
  id: number
  year: number
  month: number
  close_date: string | null
  is_open: boolean
  configured_by_id: number | null
  updated_at: string
}

export interface ScorecardComponent {
  score: string | null
  maximum: string
  status: 'ready' | 'pending' | 'not_applicable'
  [key: string]: unknown
}

export interface MonthlyPerformanceScorecard {
  cycle: { year: number; month: number; close_date: string | null }
  employee: {
    id: number
    user_id?: number
    name?: string
    email?: string
    designation?: string
    branch?: string | null
    branch_id?: number | null
  }
  status: 'pending' | 'ready' | 'finalized' | 'published' | 'excluded' | 'not_published'
  overall_score: string | null
  components: Record<string, ScorecardComponent>
  blockers: string[]
  viewer_review_types?: Array<'peer' | 'management' | 'branch'>
  reviewer_assignments?: Array<{
    review_type: 'management' | 'branch'
    reviewer_employee_id: number
    reviewer_name: string
    reason: string
  }>
  reviews?: Array<{
    id: number
    type: 'peer' | 'management' | 'branch'
    rating: number | null
    dimension_ratings: Record<string, number>
    private_comment: string
    evidence_note: string
    reviewer: { id: number; name: string; email: string }
    submitted_at: string
  }>
  review_requests?: Array<{
    id: number
    reason: string
    status: string
    response: string
    created_at: string
    resolved_at: string | null
  }>
}

export interface ScorecardListResponse {
  cycle: PerformanceCycle
  count: number
  items: MonthlyPerformanceScorecard[]
  limit: number
  offset: number
}

export interface ScorecardLeaderboardResponse {
  cycle: PerformanceCycle
  count: number
  items: Array<{
    rank: number
    employee_id: number
    name: string
    branch: string | null
    score: string
  }>
}

export interface ScorecardReviewRequestItem {
  id: number
  employee_id: number
  employee_name: string
  branch: string | null
  year: number
  month: number
  reason: string
  created_at: string
}

const basePath = '/performance-scorecards'

function periodQuery(year: number, month: number) {
  return new URLSearchParams({ year: String(year), month: String(month) }).toString()
}

export const monthlyPerformanceScorecardsApi = {
  cycles: (signal?: AbortSignal) =>
    apiClient.get<PerformanceCycle[]>(`${basePath}/cycles`, { signal }),
  configureCycle: (year: number, month: number, closeDate: string) =>
    apiClient.put<PerformanceCycle>(`${basePath}/cycles/${year}/${month}`, {
      close_date: closeDate,
    }),
  mine: (year: number, month: number, signal?: AbortSignal) =>
    apiClient.get<MonthlyPerformanceScorecard>(`${basePath}/me?${periodQuery(year, month)}`, {
      signal,
    }),
  list: (
    year: number,
    month: number,
    status = 'all',
    limit = 50,
    offset = 0,
    signal?: AbortSignal,
  ) => {
    const query = new URLSearchParams({
      year: String(year),
      month: String(month),
      status,
      limit: String(limit),
      offset: String(offset),
    })
    return apiClient.get<ScorecardListResponse>(`${basePath}/employees?${query}`, { signal })
  },
  employee: (employeeId: number, year: number, month: number, signal?: AbortSignal) =>
    apiClient.get<MonthlyPerformanceScorecard>(
      `${basePath}/employees/${employeeId}?${periodQuery(year, month)}`,
      { signal },
    ),
  leaderboard: (year: number, month: number, signal?: AbortSignal) =>
    apiClient.get<ScorecardLeaderboardResponse>(
      `${basePath}/leaderboard?${periodQuery(year, month)}`,
      { signal },
    ),
  submitRating: (
    employeeId: number,
    year: number,
    month: number,
    reviewType: 'peer' | 'management',
    rating: number,
    privateComment: string,
  ) =>
    apiClient.post(
      `${basePath}/employees/${employeeId}/reviews/${reviewType}?${periodQuery(year, month)}`,
      { rating, private_comment: privateComment },
    ),
  submitBranchReview: (
    employeeId: number,
    year: number,
    month: number,
    dimensionRatings: Record<string, number>,
    evidenceNote: string,
    privateComment: string,
  ) =>
    apiClient.post(
      `${basePath}/employees/${employeeId}/reviews/branch?${periodQuery(year, month)}`,
      {
        dimension_ratings: dimensionRatings,
        evidence_note: evidenceNote,
        private_comment: privateComment,
      },
    ),
  assignReviewer: (
    employeeId: number,
    year: number,
    month: number,
    reviewType: 'management' | 'branch',
    reviewerEmployeeId: number,
    reason: string,
  ) =>
    apiClient.put(
      `${basePath}/employees/${employeeId}/reviewer-assignment?${periodQuery(year, month)}`,
      { review_type: reviewType, reviewer_employee_id: reviewerEmployeeId, reason },
    ),
  decideKpiActual: (
    employeeId: number,
    recordId: number,
    year: number,
    month: number,
    decision: 'approved' | 'rejected',
    reason: string,
  ) =>
    apiClient.post(
      `${basePath}/employees/${employeeId}/kpi-records/${recordId}/decision?${periodQuery(year, month)}`,
      { decision, reason },
    ),
  finalize: (employeeId: number, year: number, month: number, reason: string) =>
    apiClient.post<MonthlyPerformanceScorecard>(
      `${basePath}/employees/${employeeId}/finalize?${periodQuery(year, month)}`,
      { reason },
    ),
  publish: (employeeId: number, year: number, month: number) =>
    apiClient.post<MonthlyPerformanceScorecard>(
      `${basePath}/employees/${employeeId}/publish?${periodQuery(year, month)}`,
    ),
  reopen: (employeeId: number, year: number, month: number, reason: string) =>
    apiClient.post<MonthlyPerformanceScorecard>(
      `${basePath}/employees/${employeeId}/reopen?${periodQuery(year, month)}`,
      { reason },
    ),
  requestReview: (year: number, month: number, reason: string) =>
    apiClient.post(`${basePath}/me/review-requests?${periodQuery(year, month)}`, { reason }),
  reviewRequests: (year: number, month: number, signal?: AbortSignal) =>
    apiClient.get<{ items: ScorecardReviewRequestItem[] }>(
      `${basePath}/review-requests?${periodQuery(year, month)}`,
      { signal },
    ),
  resolveReviewRequest: (id: number, response: string, reopenScorecard = false, reason?: string) =>
    apiClient.post(`${basePath}/review-requests/${id}/resolution`, {
      response,
      reopen_scorecard: reopenScorecard,
      reason,
    }),
}
