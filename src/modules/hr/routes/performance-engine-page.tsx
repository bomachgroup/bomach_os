import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate, useSearch } from '@tanstack/react-router'
import {
  Activity,
  CalendarDays,
  Check,
  ChevronRight,
  CircleAlert,
  ClipboardCheck,
  Send,
  ShieldCheck,
} from 'lucide-react'
import { useState } from 'react'

import {
  monthlyPerformanceScorecardsApi,
  type MonthlyPerformanceScorecard,
} from '@/modules/hr/monthly-performance-scorecards.api'
import {
  monthlyPerformanceScorecardKeys,
  monthlyPerformanceScorecardOptions,
  monthlyPerformanceScorecardsListOptions,
  performanceCyclesOptions,
  scorecardReviewRequestsOptions,
} from '@/modules/hr/monthly-performance-scorecards.queries'
import { performanceEmployeeChoicesOptions } from '@/modules/hr/performance-analytics.queries'
import type { ScorecardSearch } from '@/modules/hr/performance-analytics.search'
import { authSessionQueryOptions, hasPermission } from '@/shared/auth/session'
import { useToast } from '@/shared/feedback/use-toast'
import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'
import { DropdownSelect } from '@/shared/ui/dropdown-select'
import { EmptyState, ErrorState, SectionErrorState, Skeleton } from '@/shared/ui/feedback-states'
import { FormControl } from '@/shared/ui/form-control'
import { PageLayout } from '@/shared/ui/page-layout'
import { StatusChip } from '@/shared/ui/status-chip'

const MONTHS = Array.from({ length: 12 }, (_, index) => ({
  value: String(index + 1),
  label: new Intl.DateTimeFormat(undefined, { month: 'long' }).format(new Date(2024, index, 1)),
}))
const DIMENSIONS = [
  ['collaboration', 'Collaboration'],
  ['team_support', 'Team support'],
  ['customer_partner_support', 'Customer and partner support'],
  ['process_improvement', 'Process improvement'],
  ['knowledge_sharing', 'Knowledge sharing'],
] as const

function scoreLabel(score: string | null) {
  return score == null ? 'Pending' : Number(score).toFixed(2)
}

function statusTone(
  status: string,
): 'success' | 'warning' | 'danger' | 'info' | 'primary' | 'neutral' {
  if (status === 'ready' || status === 'published') return 'success'
  if (status === 'pending') return 'warning'
  if (status === 'excluded') return 'neutral'
  if (status === 'finalized') return 'info'
  return 'neutral'
}

export function PerformanceEnginePage() {
  const search = useSearch({ from: '/_protected/hr/performance-engine' }) as ScorecardSearch
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { showToast } = useToast()
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<number | null>(null)
  const [closeDate, setCloseDate] = useState('')
  const [reviewType, setReviewType] = useState<'peer' | 'management' | 'branch'>('peer')
  const [rating, setRating] = useState('3')
  const [privateComment, setPrivateComment] = useState('')
  const [dimensionRatings, setDimensionRatings] = useState<Record<string, number>>({})
  const [evidenceNote, setEvidenceNote] = useState('')
  const [actionReason, setActionReason] = useState('')
  const [kpiDecisionReason, setKpiDecisionReason] = useState('')
  const [reviewerType, setReviewerType] = useState<'management' | 'branch'>('management')
  const [reviewerId, setReviewerId] = useState('')
  const [assignmentReason, setAssignmentReason] = useState('')
  const [requestResponses, setRequestResponses] = useState<Record<number, string>>({})
  const [requestReopen, setRequestReopen] = useState<Record<number, boolean>>({})
  const [requestReopenReason, setRequestReopenReason] = useState<Record<number, string>>({})

  const sessionQuery = useQuery(authSessionQueryOptions())
  const session = sessionQuery.data
  const permissions = session?.permissions ?? {}
  const canList = hasPermission(permissions, 'monthly_scorecards', 'list')
  const canConfigure = hasPermission(permissions, 'monthly_scorecards', 'configure_cycle')
  const canAssignReviewer = hasPermission(permissions, 'monthly_scorecards', 'assign_reviewer')
  const canPeerReview = hasPermission(permissions, 'monthly_scorecards', 'peer_review')
  const canManagementReview = hasPermission(permissions, 'monthly_scorecards', 'management_review')
  const canBranchReview = hasPermission(permissions, 'monthly_scorecards', 'branch_review')
  const canApproveKpi = hasPermission(permissions, 'monthly_scorecards', 'approve_kpi_actual')
  const canFinalize = hasPermission(permissions, 'monthly_scorecards', 'finalize')
  const canPublish = hasPermission(permissions, 'monthly_scorecards', 'publish')
  const canReopen = hasPermission(permissions, 'monthly_scorecards', 'reopen')
  const canResolveRequests = hasPermission(
    permissions,
    'monthly_scorecards',
    'resolve_review_request',
  )
  const canViewRequests = hasPermission(permissions, 'monthly_scorecards', 'list_review_requests')
  const userId = session?.user.id ?? 0
  const employeeKey = session?.employee.employee_id ?? ''

  const cycleQuery = useQuery({
    ...performanceCyclesOptions(),
    enabled: Boolean(session && canList),
  })
  const cycle = cycleQuery.data?.find(
    (row) => row.year === search.year && row.month === search.month,
  )
  const listQuery = useQuery({
    ...monthlyPerformanceScorecardsListOptions(search.year, search.month),
    enabled: Boolean(session && canList && cycle),
  })
  const selectedQuery = useQuery({
    ...monthlyPerformanceScorecardOptions(selectedEmployeeId ?? 0, search.year, search.month),
    enabled: Boolean(selectedEmployeeId && canList && cycle),
  })
  const reviewerChoicesQuery = useQuery({
    ...performanceEmployeeChoicesOptions(userId, employeeKey),
    enabled: Boolean(session && canAssignReviewer),
  })
  const reviewRequestsQuery = useQuery({
    ...scorecardReviewRequestsOptions(search.year, search.month),
    enabled: Boolean(session && canViewRequests && cycle),
  })
  const scorecards = listQuery.data?.items ?? []
  const selected = selectedQuery.data
  const employeeChoices = reviewerChoicesQuery.data ?? []

  const refreshCycle = async (employeeId?: number) => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: monthlyPerformanceScorecardKeys.cycles }),
      queryClient.invalidateQueries({
        queryKey: monthlyPerformanceScorecardKeys.list(search.year, search.month, 'all'),
      }),
      queryClient.invalidateQueries({
        queryKey: monthlyPerformanceScorecardKeys.reviewRequests(search.year, search.month),
      }),
      queryClient.invalidateQueries({
        queryKey: monthlyPerformanceScorecardKeys.leaderboard(search.year, search.month),
      }),
      ...(employeeId
        ? [
            queryClient.invalidateQueries({
              queryKey: monthlyPerformanceScorecardKeys.employee(
                employeeId,
                search.year,
                search.month,
              ),
            }),
          ]
        : []),
    ])
  }
  const actionMutation = useMutation({
    mutationFn: (action: () => Promise<unknown>) => action(),
    onSuccess: async () => {
      await refreshCycle(selectedEmployeeId ?? undefined)
      showToast({
        title: 'Scorecard updated',
        description: 'The monthly performance data has been refreshed.',
      })
    },
  })

  const updateSearch = (updates: Partial<ScorecardSearch>) =>
    void navigate({
      to: '/hr/performance-engine',
      search: (previous: ScorecardSearch) => ({ ...previous, ...updates }),
      resetScroll: false,
    })
  const runAction = (action: () => Promise<unknown>) => actionMutation.mutate(action)

  if (sessionQuery.isError)
    return (
      <PageLayout title="Monthly performance">
        <ErrorState
          title="Your HR session could not be loaded"
          description="Retry loading your account and scorecard permissions."
          error={sessionQuery.error}
        />
      </PageLayout>
    )
  if (session && !canList)
    return (
      <PageLayout title="Monthly performance">
        <ErrorState
          title="You can’t access the performance cycle"
          description="Your role does not have permission to list monthly scorecards."
        />
      </PageLayout>
    )

  return (
    <PageLayout
      title="Monthly performance"
      subtitle="Configure the close date, complete evidence-based reviews, and publish employee scorecards."
      leading={<Activity className="size-5" aria-hidden="true" />}
    >
      <div className="space-y-5">
        <Card className="tablet:flex-row tablet:items-end tablet:justify-between flex min-w-0 flex-col gap-4 p-4">
          <div className="min-w-0">
            <p className="text-overline text-primary font-semibold">Monthly scorecard cycle</p>
            <h2 className="text-h3 text-text-primary mt-1 font-semibold">
              {new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' }).format(
                new Date(search.year, search.month - 1, 1),
              )}
            </h2>
            <p className="text-caption text-text-secondary mt-1">
              Scores stay private to authorized reviewers until finalized and published.
            </p>
          </div>
          <div className="phone:grid-cols-2 tablet:max-w-lg grid w-full gap-3">
            <FormControl id="engine-month" label="Month">
              <DropdownSelect
                value={String(search.month)}
                options={MONTHS}
                onChange={(value) => {
                  setSelectedEmployeeId(null)
                  updateSearch({ month: Number(value) })
                }}
                aria-label="Select performance month"
              />
            </FormControl>
            <FormControl id="engine-year" label="Year">
              <DropdownSelect
                value={String(search.year)}
                options={Array.from({ length: 6 }, (_, index) =>
                  String(new Date().getFullYear() - index),
                ).map((year) => ({ value: year, label: year }))}
                onChange={(value) => {
                  setSelectedEmployeeId(null)
                  updateSearch({ year: Number(value) })
                }}
                aria-label="Select performance year"
              />
            </FormControl>
          </div>
        </Card>

        {canConfigure ? (
          <Card className="tablet:flex-row tablet:items-end flex min-w-0 flex-col gap-3 p-4">
            <div className="min-w-0 flex-1">
              <p className="text-label text-text-primary font-semibold">Cycle close date</p>
              <p className="text-caption text-text-secondary mt-1">
                Employees and reviewers can submit until this date; finalization becomes available
                after it passes.
              </p>
            </div>
            <FormControl id="scorecard-close-date" label="Close date">
              <input
                className="border-border-subtle bg-surface text-text-primary focus:border-primary focus:ring-primary/20 rounded-control text-body-sm min-h-11 w-full border px-3 outline-none focus:ring-2"
                type="date"
                value={closeDate || cycle?.close_date || ''}
                onChange={(event) => setCloseDate(event.target.value)}
              />
            </FormControl>
            <Button
              disabled={(!closeDate && !cycle?.close_date) || actionMutation.isPending}
              onClick={() =>
                runAction(() =>
                  monthlyPerformanceScorecardsApi.configureCycle(
                    search.year,
                    search.month,
                    closeDate || cycle?.close_date || '',
                  ),
                )
              }
            >
              <CalendarDays className="size-4" aria-hidden="true" />
              Save close date
            </Button>
          </Card>
        ) : (
          <Card className="flex min-w-0 items-start gap-3 p-4">
            <CalendarDays className="text-primary mt-0.5 size-5 shrink-0" aria-hidden="true" />
            <div>
              <p className="text-label text-text-primary font-semibold">Cycle close date</p>
              <p className="text-caption text-text-secondary mt-1">
                {cycle?.close_date
                  ? new Date(`${cycle.close_date}T00:00:00`).toLocaleDateString()
                  : 'Not configured'}
              </p>
            </div>
          </Card>
        )}

        {canViewRequests ? (
          <Card className="tablet:p-5 space-y-3 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-h3 text-text-primary font-semibold">
                  Employee review requests
                </h2>
                <p className="text-caption text-text-secondary mt-1">
                  Published-scorecard questions for this cycle.
                </p>
              </div>
              <StatusChip
                label={String(reviewRequestsQuery.data?.items.length ?? 0)}
                tone="primary"
              />
            </div>
            {cycleQuery.isPending && !cycleQuery.data ? (
              <Skeleton className="h-20 w-full" />
            ) : cycleQuery.isError && !cycleQuery.data ? (
              <SectionErrorState
                title="Cycle details could not be loaded"
                description="Retry to check whether this month has been configured."
                onRetry={() => void cycleQuery.refetch()}
              />
            ) : !cycle ? (
              <p className="text-caption text-text-secondary rounded-control bg-surface-muted p-4">
                Review requests will appear after this monthly cycle is configured.
              </p>
            ) : reviewRequestsQuery.isPending ? (
              <Skeleton className="h-20 w-full" />
            ) : reviewRequestsQuery.isError ? (
              <SectionErrorState
                title="Review requests could not be loaded"
                description="Cycle data is still available. Retry to load employee requests."
                onRetry={() => void reviewRequestsQuery.refetch()}
              />
            ) : reviewRequestsQuery.data?.items.length ? (
              <div className="space-y-3">
                {reviewRequestsQuery.data.items.map((request) => (
                  <article
                    key={request.id}
                    className="border-border-subtle bg-surface rounded-control min-w-0 border p-3 sm:p-4"
                  >
                    <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0">
                        <h3 className="text-label text-text-primary font-semibold break-words">
                          {request.employee_name}
                        </h3>
                        <p className="text-caption text-text-secondary mt-0.5">
                          {request.branch || 'Branch not assigned'} · {request.month}/{request.year}
                        </p>
                        <p className="text-body-sm text-text-primary mt-3 whitespace-pre-wrap">
                          {request.reason}
                        </p>
                      </div>
                      <time
                        className="text-caption text-text-muted shrink-0"
                        dateTime={request.created_at}
                      >
                        {new Date(request.created_at).toLocaleDateString()}
                      </time>
                    </div>
                    {canResolveRequests ? (
                      <div className="mt-3 grid gap-3">
                        <FormControl id={`review-response-${request.id}`} label="Response">
                          <textarea
                            className="border-border-subtle bg-surface text-text-primary focus:border-primary focus:ring-primary/20 rounded-control text-body-sm min-h-20 w-full border px-3 py-2 outline-none focus:ring-2"
                            value={requestResponses[request.id] ?? ''}
                            onChange={(event) =>
                              setRequestResponses((previous) => ({
                                ...previous,
                                [request.id]: event.target.value,
                              }))
                            }
                          />
                        </FormControl>
                        <label className="text-caption text-text-secondary flex items-start gap-2">
                          <input
                            type="checkbox"
                            checked={requestReopen[request.id] ?? false}
                            onChange={(event) =>
                              setRequestReopen((previous) => ({
                                ...previous,
                                [request.id]: event.target.checked,
                              }))
                            }
                          />
                          Reopen the published scorecard for correction
                        </label>
                        {requestReopen[request.id] ? (
                          <FormControl id={`reopen-reason-${request.id}`} label="Reopen reason">
                            <input
                              className="border-border-subtle bg-surface text-text-primary focus:border-primary focus:ring-primary/20 rounded-control text-body-sm min-h-11 w-full border px-3 outline-none focus:ring-2"
                              value={requestReopenReason[request.id] ?? ''}
                              onChange={(event) =>
                                setRequestReopenReason((previous) => ({
                                  ...previous,
                                  [request.id]: event.target.value,
                                }))
                              }
                            />
                          </FormControl>
                        ) : null}
                        <div className="flex justify-end">
                          <Button
                            disabled={
                              !requestResponses[request.id]?.trim() ||
                              (requestReopen[request.id] &&
                                !requestReopenReason[request.id]?.trim()) ||
                              actionMutation.isPending
                            }
                            onClick={() =>
                              runAction(() =>
                                monthlyPerformanceScorecardsApi.resolveReviewRequest(
                                  request.id,
                                  requestResponses[request.id] ?? '',
                                  requestReopen[request.id] ?? false,
                                  requestReopenReason[request.id],
                                ),
                              )
                            }
                          >
                            <Check className="size-4" aria-hidden="true" />
                            Respond
                          </Button>
                        </div>
                      </div>
                    ) : null}
                  </article>
                ))}
              </div>
            ) : (
              <p className="text-caption text-text-secondary rounded-control bg-surface-muted p-4">
                No employee review requests are open for this cycle.
              </p>
            )}
          </Card>
        ) : null}

        <div className="desktop:grid-cols-[minmax(18rem,0.8fr)_minmax(0,1.2fr)] grid min-w-0 gap-5">
          <Card
            className={`tablet:p-5 min-w-0 space-y-3 p-4 ${!cycle && !cycleQuery.isPending && !cycleQuery.isError ? 'desktop:col-span-2' : ''}`}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-h3 text-text-primary font-semibold">Employee scorecards</h2>
                <p className="text-caption text-text-secondary mt-1">
                  {listQuery.data?.count ?? 0} in scope
                </p>
              </div>
            </div>
            {cycleQuery.isPending && !cycleQuery.data ? (
              <div className="space-y-2">
                {[0, 1, 2].map((item) => (
                  <Skeleton key={item} className="h-20 w-full" />
                ))}
              </div>
            ) : cycleQuery.isError && !cycleQuery.data ? (
              <SectionErrorState
                title="Cycle details could not be loaded"
                description="Retry to check whether this month has been configured."
                onRetry={() => void cycleQuery.refetch()}
              />
            ) : !cycle ? (
              <EmptyState
                icon={<CalendarDays className="size-6" aria-hidden="true" />}
                title={canConfigure ? 'No cycle configured' : 'Cycle not configured'}
                description={
                  canConfigure
                    ? 'Save a close date above to create this month’s cycle and load its employee scorecards.'
                    : 'An authorized manager must configure this month before employee scorecards can be reviewed.'
                }
              />
            ) : listQuery.isPending ? (
              <div className="space-y-2">
                {[0, 1, 2].map((item) => (
                  <Skeleton key={item} className="h-20 w-full" />
                ))}
              </div>
            ) : listQuery.isError ? (
              <SectionErrorState
                title="Scorecards could not be loaded"
                description="Retry to load employees for this cycle."
                onRetry={() => void listQuery.refetch()}
              />
            ) : scorecards.length ? (
              <div className="max-h-[52rem] space-y-2 overflow-x-hidden overflow-y-auto pr-1">
                {scorecards.map((scorecard) => (
                  <button
                    key={scorecard.employee.id}
                    type="button"
                    onClick={() => setSelectedEmployeeId(scorecard.employee.id)}
                    className={`border-border-subtle rounded-control focus-visible:ring-primary flex w-full min-w-0 items-start gap-3 border p-3 text-left transition-colors focus-visible:ring-2 focus-visible:outline-none ${selectedEmployeeId === scorecard.employee.id ? 'bg-primary-subtle/60 border-primary/40' : 'bg-surface hover:bg-surface-muted'}`}
                  >
                    <span className="bg-primary-subtle text-primary flex size-10 shrink-0 items-center justify-center rounded-xl">
                      <ClipboardCheck className="size-5" aria-hidden="true" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex min-w-0 flex-wrap items-center gap-2">
                        <span className="text-label text-text-primary font-semibold break-words">
                          {scorecard.employee.name || `Employee #${scorecard.employee.id}`}
                        </span>
                        <StatusChip
                          dense
                          label={scorecard.status.replaceAll('_', ' ')}
                          tone={statusTone(scorecard.status)}
                        />
                      </span>
                      <span className="text-caption text-text-secondary mt-1 block truncate">
                        {scorecard.employee.branch || 'Branch not assigned'}
                        {scorecard.employee.designation
                          ? ` · ${scorecard.employee.designation}`
                          : ''}
                      </span>
                      <span className="text-caption text-text-muted mt-1 block">
                        {scoreLabel(scorecard.overall_score)}
                        {scorecard.overall_score ? ' / 100' : ''}
                        {scorecard.blockers.length
                          ? ` · ${scorecard.blockers.length} blocker${scorecard.blockers.length === 1 ? '' : 's'}`
                          : ''}
                      </span>
                    </span>
                    <ChevronRight
                      className="text-text-muted mt-1 size-4 shrink-0"
                      aria-hidden="true"
                    />
                  </button>
                ))}
              </div>
            ) : (
              <EmptyState
                icon={<ClipboardCheck className="size-6" aria-hidden="true" />}
                title="No employee scorecards"
                description="Active employees will appear here once they are in scope for this cycle."
              />
            )}
          </Card>

          <Card
            className={`tablet:p-5 min-w-0 space-y-4 p-4 ${!cycle && !cycleQuery.isPending && !cycleQuery.isError ? 'hidden' : ''}`}
          >
            {cycleQuery.isPending && !cycleQuery.data ? (
              <Skeleton className="h-64 w-full" />
            ) : cycleQuery.isError && !cycleQuery.data ? (
              <SectionErrorState
                title="Cycle details could not be loaded"
                description="Retry to check whether this month has been configured."
                onRetry={() => void cycleQuery.refetch()}
              />
            ) : !cycle ? (
              <EmptyState
                icon={<CalendarDays className="size-6" aria-hidden="true" />}
                title="Cycle not configured"
                description="Configure the monthly cycle before opening employee details."
              />
            ) : !selectedEmployeeId ? (
              <EmptyState
                icon={<ShieldCheck className="size-6" aria-hidden="true" />}
                title="Select an employee"
                description="Choose a scorecard to review its source-backed results, required actions, and workflow status."
              />
            ) : selectedQuery.isPending ? (
              <div className="space-y-3">
                <Skeleton className="h-20 w-full" />
                <Skeleton className="h-64 w-full" />
              </div>
            ) : selectedQuery.isError ? (
              <SectionErrorState
                title="Scorecard details could not be loaded"
                description="The employee list is still available. Retry to load the selected record."
                onRetry={() => void selectedQuery.refetch()}
              />
            ) : selected ? (
              <ScorecardDetail
                scorecard={selected}
                reviewerEmployeeId={session?.employee.id ?? null}
                canPeerReview={
                  canPeerReview && selected.viewer_review_types?.includes('peer') === true
                }
                canManagementReview={
                  canManagementReview &&
                  selected.viewer_review_types?.includes('management') === true
                }
                canBranchReview={
                  canBranchReview && selected.viewer_review_types?.includes('branch') === true
                }
                canAssignReviewer={canAssignReviewer}
                canApproveKpi={canApproveKpi}
                canFinalize={canFinalize}
                canPublish={canPublish}
                canReopen={canReopen}
                cycleCloseDate={cycle?.close_date ?? null}
                employeeChoices={employeeChoices}
                reviewType={reviewType}
                setReviewType={setReviewType}
                rating={rating}
                setRating={setRating}
                privateComment={privateComment}
                setPrivateComment={setPrivateComment}
                dimensionRatings={dimensionRatings}
                setDimensionRatings={setDimensionRatings}
                evidenceNote={evidenceNote}
                setEvidenceNote={setEvidenceNote}
                actionReason={actionReason}
                setActionReason={setActionReason}
                kpiDecisionReason={kpiDecisionReason}
                setKpiDecisionReason={setKpiDecisionReason}
                reviewerType={reviewerType}
                setReviewerType={setReviewerType}
                reviewerId={reviewerId}
                setReviewerId={setReviewerId}
                assignmentReason={assignmentReason}
                setAssignmentReason={setAssignmentReason}
                isSaving={actionMutation.isPending}
                onReview={(kind, value) =>
                  runAction(() =>
                    kind === 'branch'
                      ? monthlyPerformanceScorecardsApi.submitBranchReview(
                          selected.employee.id,
                          search.year,
                          search.month,
                          value,
                          evidenceNote,
                          privateComment,
                        )
                      : monthlyPerformanceScorecardsApi.submitRating(
                          selected.employee.id,
                          search.year,
                          search.month,
                          kind,
                          Number(rating),
                          privateComment,
                        ),
                  )
                }
                onAssign={() =>
                  runAction(() =>
                    monthlyPerformanceScorecardsApi.assignReviewer(
                      selected.employee.id,
                      search.year,
                      search.month,
                      reviewerType,
                      Number(reviewerId),
                      assignmentReason,
                    ),
                  )
                }
                onKpiDecision={(recordId, decision) =>
                  runAction(() =>
                    monthlyPerformanceScorecardsApi.decideKpiActual(
                      selected.employee.id,
                      recordId,
                      search.year,
                      search.month,
                      decision,
                      kpiDecisionReason,
                    ),
                  )
                }
                onFinalize={() =>
                  runAction(() =>
                    monthlyPerformanceScorecardsApi.finalize(
                      selected.employee.id,
                      search.year,
                      search.month,
                      actionReason,
                    ),
                  )
                }
                onPublish={() =>
                  runAction(() =>
                    monthlyPerformanceScorecardsApi.publish(
                      selected.employee.id,
                      search.year,
                      search.month,
                    ),
                  )
                }
                onReopen={() =>
                  runAction(() =>
                    monthlyPerformanceScorecardsApi.reopen(
                      selected.employee.id,
                      search.year,
                      search.month,
                      actionReason,
                    ),
                  )
                }
              />
            ) : null}
            {actionMutation.isError ? (
              <p className="text-caption text-danger" role="alert">
                {actionMutation.error.message}
              </p>
            ) : null}
          </Card>
        </div>
      </div>
    </PageLayout>
  )
}

type ScorecardDetailProps = {
  scorecard: MonthlyPerformanceScorecard
  reviewerEmployeeId: number | null
  canPeerReview: boolean
  canManagementReview: boolean
  canBranchReview: boolean
  canAssignReviewer: boolean
  canApproveKpi: boolean
  canFinalize: boolean
  canPublish: boolean
  canReopen: boolean
  cycleCloseDate: string | null
  employeeChoices: Array<{
    id: number
    fullName: string
    employeeCode: string
    branchName: string | null
  }>
  reviewType: 'peer' | 'management' | 'branch'
  setReviewType: (value: 'peer' | 'management' | 'branch') => void
  rating: string
  setRating: (value: string) => void
  privateComment: string
  setPrivateComment: (value: string) => void
  dimensionRatings: Record<string, number>
  setDimensionRatings: (value: Record<string, number>) => void
  evidenceNote: string
  setEvidenceNote: (value: string) => void
  actionReason: string
  setActionReason: (value: string) => void
  kpiDecisionReason: string
  setKpiDecisionReason: (value: string) => void
  reviewerType: 'management' | 'branch'
  setReviewerType: (value: 'management' | 'branch') => void
  reviewerId: string
  setReviewerId: (value: string) => void
  assignmentReason: string
  setAssignmentReason: (value: string) => void
  isSaving: boolean
  onReview: (kind: 'peer' | 'management' | 'branch', value: Record<string, number>) => void
  onAssign: () => void
  onKpiDecision: (recordId: number, decision: 'approved' | 'rejected') => void
  onFinalize: () => void
  onPublish: () => void
  onReopen: () => void
}

function ScorecardDetail(props: ScorecardDetailProps) {
  const { scorecard } = props
  const employee = scorecard.employee
  const allowedReviewTypes: Array<'peer' | 'management' | 'branch'> = [
    ...(props.canPeerReview ? ['peer' as const] : []),
    ...(props.canManagementReview ? ['management' as const] : []),
    ...(props.canBranchReview ? ['branch' as const] : []),
  ]
  const activeReviewType = allowedReviewTypes.includes(props.reviewType)
    ? props.reviewType
    : (allowedReviewTypes[0] ?? 'peer')
  const reviewPermission = allowedReviewTypes.length > 0 && employee.id !== props.reviewerEmployeeId
  const measures = Array.isArray(scorecard.components.targets_kpis?.measures)
    ? (scorecard.components.targets_kpis.measures as Array<Record<string, unknown>>)
    : []
  const needsReopenReason = scorecard.status === 'finalized' || scorecard.status === 'published'
  return (
    <div className="min-w-0 space-y-4">
      <div className="border-border-subtle flex min-w-0 flex-col gap-3 border-b pb-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <p className="text-overline text-primary font-semibold">Employee scorecard</p>
          <h2 className="text-h3 text-text-primary mt-1 font-semibold break-words">
            {employee.name || `Employee #${employee.id}`}
          </h2>
          <p className="text-caption text-text-secondary mt-1">
            {employee.designation || 'Employee'} · {employee.branch || 'Branch not assigned'}
          </p>
        </div>
        <StatusChip
          label={scorecard.status.replaceAll('_', ' ')}
          tone={statusTone(scorecard.status)}
        />
      </div>
      {scorecard.blockers.length ? (
        <div className="border-warning/20 bg-warning-subtle/50 rounded-control border p-3">
          <p className="text-caption text-warning-foreground flex items-center gap-2 font-semibold">
            <CircleAlert className="size-4" aria-hidden="true" />
            Items to resolve before finalization
          </p>
          <ul className="text-caption text-text-secondary mt-2 list-disc space-y-1 pl-5">
            {scorecard.blockers.map((blocker) => (
              <li key={blocker}>{blocker}</li>
            ))}
          </ul>
        </div>
      ) : null}
      <div className="grid gap-2 sm:grid-cols-2">
        {Object.entries(scorecard.components).map(([key, component]) => (
          <div
            key={key}
            className="border-border-subtle bg-surface-muted rounded-control min-w-0 border p-3"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-caption text-text-primary font-semibold">
                  {key.replaceAll('_', ' ')}
                </p>
                <StatusChip
                  dense
                  label={component.status.replaceAll('_', ' ')}
                  tone={statusTone(component.status)}
                  className="mt-1"
                />
              </div>
              <p className="text-label text-text-primary shrink-0 font-semibold tabular-nums">
                {scoreLabel(component.score)}
                <span className="text-caption text-text-secondary font-normal">
                  {' '}
                  / {component.maximum}
                </span>
              </p>
            </div>
          </div>
        ))}
      </div>

      {measures.length ? (
        <section className="space-y-2">
          <h3 className="text-label text-text-primary font-semibold">KPI and target evidence</h3>
          {measures.map((measure) => (
            <div
              key={`${String(measure.kind)}-${String(measure.id)}`}
              className="border-border-subtle rounded-control min-w-0 border p-3"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-caption text-text-primary font-semibold break-words">
                    {String(measure.name)}
                  </p>
                  <p className="text-overline text-text-secondary mt-1">
                    {String(measure.kind)} · {String(measure.direction)} · weight{' '}
                    {String(measure.weight)}%
                  </p>
                </div>
                <StatusChip
                  dense
                  label={String(measure.approval_status).replaceAll('_', ' ')}
                  tone={measure.approval_status === 'approved' ? 'success' : 'warning'}
                />
              </div>
              <p className="text-caption text-text-secondary mt-2">
                Actual{' '}
                {measure.actual == null
                  ? 'not entered'
                  : `${String(measure.actual)} ${String(measure.unit || '')}`}{' '}
                · Target {String(measure.target)} {String(measure.unit || '')} · Attainment{' '}
                {measure.attainment == null
                  ? 'pending'
                  : `${Number(measure.attainment).toFixed(1)}%`}
              </p>
              {measure.rejection_reason ? (
                <p className="text-caption text-danger-foreground mt-1">
                  Returned: {String(measure.rejection_reason)}
                </p>
              ) : null}
              {props.canApproveKpi &&
              measure.kind === 'kpi' &&
              measure.tracking_mode === 'manual' &&
              measure.actual != null &&
              measure.approval_status === 'pending' ? (
                <div className="mt-3 flex flex-wrap justify-end gap-2">
                  <input
                    aria-label="KPI rejection reason"
                    className="border-border-subtle bg-surface text-text-primary rounded-control text-caption min-h-10 min-w-32 flex-1 border px-3"
                    placeholder="Reason if returning"
                    value={props.kpiDecisionReason}
                    onChange={(event) => props.setKpiDecisionReason(event.target.value)}
                  />
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={!props.kpiDecisionReason.trim() || props.isSaving}
                    onClick={() => props.onKpiDecision(Number(measure.id), 'rejected')}
                  >
                    Return
                  </Button>
                  <Button
                    size="sm"
                    disabled={props.isSaving}
                    onClick={() => props.onKpiDecision(Number(measure.id), 'approved')}
                  >
                    <Check className="size-4" aria-hidden="true" />
                    Approve actual
                  </Button>
                </div>
              ) : null}
            </div>
          ))}
        </section>
      ) : null}

      {scorecard.reviews?.length ? (
        <section className="space-y-2">
          <h3 className="text-label text-text-primary font-semibold">Review evidence</h3>
          {scorecard.reviews.map((review) => (
            <article key={review.id} className="bg-surface-muted rounded-control p-3">
              <div className="flex flex-wrap justify-between gap-2">
                <p className="text-caption text-text-primary font-semibold">
                  {review.type === 'branch' ? 'Branch contribution' : `${review.type} review`} ·{' '}
                  {review.reviewer.name}
                </p>
                <time className="text-overline text-text-muted" dateTime={review.submitted_at}>
                  {new Date(review.submitted_at).toLocaleDateString()}
                </time>
              </div>
              {review.rating ? (
                <p className="text-caption text-text-secondary mt-1">Rating: {review.rating} / 5</p>
              ) : null}
              {review.private_comment ? (
                <p className="text-caption text-text-secondary mt-2 whitespace-pre-wrap">
                  {review.private_comment}
                </p>
              ) : null}
              {review.evidence_note ? (
                <p className="text-caption text-text-secondary mt-2">
                  <span className="font-semibold">Branch evidence: </span>
                  {review.evidence_note}
                </p>
              ) : null}
            </article>
          ))}
        </section>
      ) : null}

      {scorecard.reviewer_assignments?.length ? (
        <section className="space-y-2">
          <h3 className="text-label text-text-primary font-semibold">Assigned reviewers</h3>
          {scorecard.reviewer_assignments.map((assignment) => (
            <div key={assignment.review_type} className="bg-surface-muted rounded-control p-3">
              <p className="text-caption text-text-primary font-semibold">
                {assignment.review_type === 'branch' ? 'Branch contribution' : 'Management'} ·{' '}
                {assignment.reviewer_name}
              </p>
              <p className="text-caption text-text-secondary mt-1">{assignment.reason}</p>
            </div>
          ))}
        </section>
      ) : null}

      {reviewPermission ? (
        <section className="border-border-subtle space-y-3 border-t pt-4">
          <h3 className="text-label text-text-primary font-semibold">Submit a review</h3>
          <div className="grid gap-3 sm:grid-cols-2">
            <FormControl id="scorecard-review-type" label="Review type">
              <DropdownSelect
                value={activeReviewType}
                options={[
                  ...(props.canPeerReview ? [{ value: 'peer', label: 'Peer review' }] : []),
                  ...(props.canManagementReview
                    ? [{ value: 'management', label: 'Management review' }]
                    : []),
                  ...(props.canBranchReview
                    ? [{ value: 'branch', label: 'Branch contribution' }]
                    : []),
                ]}
                onChange={(value) => props.setReviewType(value as 'peer' | 'management' | 'branch')}
              />
            </FormControl>
            {activeReviewType !== 'branch' ? (
              <FormControl id="scorecard-rating" label="Rating (1 to 5)">
                <DropdownSelect
                  value={props.rating}
                  options={[1, 2, 3, 4, 5].map((value) => ({
                    value: String(value),
                    label: `${value} / 5`,
                  }))}
                  onChange={props.setRating}
                />
              </FormControl>
            ) : null}
          </div>
          {activeReviewType === 'branch' ? (
            <>
              <div className="grid gap-3 sm:grid-cols-2">
                {DIMENSIONS.map(([key, label]) => (
                  <FormControl key={key} id={`dimension-${key}`} label={label}>
                    <DropdownSelect
                      value={String(props.dimensionRatings[key] ?? '')}
                      options={[1, 2, 3, 4, 5].map((value) => ({
                        value: String(value),
                        label: `${value} / 5`,
                      }))}
                      onChange={(value) =>
                        props.setDimensionRatings({
                          ...props.dimensionRatings,
                          [key]: Number(value),
                        })
                      }
                      placeholder="Select a rating"
                    />
                  </FormControl>
                ))}
              </div>
              <FormControl id="branch-evidence" label="Evidence note">
                <textarea
                  className="border-border-subtle bg-surface text-text-primary rounded-control text-body-sm min-h-20 w-full border px-3 py-2"
                  value={props.evidenceNote}
                  onChange={(event) => props.setEvidenceNote(event.target.value)}
                />
              </FormControl>
            </>
          ) : null}
          <FormControl
            id="review-comment"
            label="Private reviewer comment"
            description="Visible to authorized HR reviewers, not shown in the employee scorecard."
          >
            <textarea
              className="border-border-subtle bg-surface text-text-primary rounded-control text-body-sm min-h-20 w-full border px-3 py-2"
              value={props.privateComment}
              onChange={(event) => props.setPrivateComment(event.target.value)}
            />
          </FormControl>
          <div className="flex justify-end">
            <Button
              disabled={
                props.isSaving ||
                (activeReviewType === 'branch' &&
                  DIMENSIONS.some(([key]) => !props.dimensionRatings[key]))
              }
              onClick={() => props.onReview(activeReviewType, props.dimensionRatings)}
            >
              <Send className="size-4" aria-hidden="true" />
              Submit review
            </Button>
          </div>
          <p className="text-overline text-text-muted">
            The server verifies branch, manager, reviewer assignment, and self-review rules before
            saving.
          </p>
        </section>
      ) : null}

      {props.canAssignReviewer ? (
        <section className="border-border-subtle space-y-3 border-t pt-4">
          <h3 className="text-label text-text-primary font-semibold">
            Assign an alternate reviewer
          </h3>
          <div className="grid gap-3 sm:grid-cols-2">
            <FormControl id="alternate-review-type" label="Review">
              <DropdownSelect
                value={props.reviewerType}
                options={[
                  { value: 'management', label: 'Management' },
                  { value: 'branch', label: 'Branch contribution' },
                ]}
                onChange={(value) => props.setReviewerType(value as 'management' | 'branch')}
              />
            </FormControl>
            <FormControl id="alternate-reviewer" label="Reviewer">
              <DropdownSelect
                value={props.reviewerId}
                options={props.employeeChoices
                  .filter(
                    (choice) => choice.id !== employee.id && choice.branchName === employee.branch,
                  )
                  .map((choice) => ({ value: String(choice.id), label: choice.fullName }))}
                onChange={props.setReviewerId}
                placeholder="Select a reviewer"
              />
            </FormControl>
          </div>
          <FormControl id="assignment-reason" label="Reason">
            <input
              className="border-border-subtle bg-surface text-text-primary rounded-control text-body-sm min-h-11 w-full border px-3"
              value={props.assignmentReason}
              onChange={(event) => props.setAssignmentReason(event.target.value)}
            />
          </FormControl>
          <div className="flex justify-end">
            <Button
              variant="secondary"
              disabled={!props.reviewerId || !props.assignmentReason.trim() || props.isSaving}
              onClick={props.onAssign}
            >
              Assign reviewer
            </Button>
          </div>
        </section>
      ) : null}

      <section className="border-border-subtle space-y-3 border-t pt-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-label text-text-primary font-semibold">Scorecard lifecycle</h3>
            <p className="text-overline text-text-secondary mt-1">
              Close date: {props.cycleCloseDate || 'not configured'}
            </p>
          </div>
          <StatusChip
            label={
              scorecard.overall_score == null
                ? 'No final score yet'
                : `${Number(scorecard.overall_score).toFixed(2)} / 100`
            }
            tone="primary"
          />
        </div>
        {needsReopenReason ? (
          <FormControl id="scorecard-action-reason" label="Reason for reopening">
            <input
              className="border-border-subtle bg-surface text-text-primary rounded-control text-body-sm min-h-11 w-full border px-3"
              value={props.actionReason}
              onChange={(event) => props.setActionReason(event.target.value)}
            />
          </FormControl>
        ) : null}
        <div className="flex flex-wrap justify-end gap-2">
          {props.canFinalize && scorecard.status === 'ready' ? (
            <Button
              disabled={
                !props.cycleCloseDate ||
                new Date(`${props.cycleCloseDate}T23:59:59`) >= new Date() ||
                props.isSaving
              }
              onClick={props.onFinalize}
            >
              <ShieldCheck className="size-4" aria-hidden="true" />
              Finalize
            </Button>
          ) : null}
          {props.canPublish && scorecard.status === 'finalized' ? (
            <Button disabled={props.isSaving} onClick={props.onPublish}>
              <Send className="size-4" aria-hidden="true" />
              Publish to employee
            </Button>
          ) : null}
          {props.canReopen && needsReopenReason ? (
            <Button
              variant="secondary"
              disabled={!props.actionReason.trim() || props.isSaving}
              onClick={props.onReopen}
            >
              Reopen scorecard
            </Button>
          ) : null}
        </div>
      </section>
    </div>
  )
}
