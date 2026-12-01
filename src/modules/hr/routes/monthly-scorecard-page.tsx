import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { CalendarDays, ChartNoAxesCombined, MessageSquareText } from 'lucide-react'
import { useState } from 'react'

import {
  monthlyPerformanceScorecardsApi,
  type MonthlyPerformanceScorecard,
} from '@/modules/hr/monthly-performance-scorecards.api'
import {
  myMonthlyPerformanceScorecardOptions,
  monthlyPerformanceScorecardKeys,
} from '@/modules/hr/monthly-performance-scorecards.queries'
import { type ScorecardSearch } from '@/modules/hr/performance-analytics.search'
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

function years(): { value: string; label: string }[] {
  const currentYear = new Date().getFullYear()
  return Array.from({ length: 5 }, (_, index) => {
    const year = currentYear - 2 + index
    return { value: String(year), label: String(year) }
  })
}

function formatPeriod(month: number, year: number): string {
  return new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' }).format(
    new Date(year, month - 1, 1),
  )
}

const COMPONENTS = [
  ['daily_work', 'Daily work reports'],
  ['targets_kpis', 'KPIs and targets'],
  ['attendance', 'Attendance'],
  ['branch_contribution', 'Branch contribution'],
  ['behaviour', 'Behaviour and conduct'],
] as const

function displayScore(scorecard: MonthlyPerformanceScorecard) {
  return scorecard.overall_score == null ? '—' : Number(scorecard.overall_score).toFixed(2)
}

function ScorecardBreakdown({ scorecard }: { scorecard: MonthlyPerformanceScorecard }) {
  return (
    <div className="space-y-4">
      <Card className="tablet:p-5 flex min-w-0 flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <p className="text-overline text-primary font-semibold">Published monthly scorecard</p>
          <h2 className="text-h2 text-text-primary mt-1 font-semibold">
            {scorecard.employee.name || 'Your scorecard'}
          </h2>
          <p className="text-caption text-text-secondary mt-1">
            {scorecard.employee.designation || 'Employee'}
            {scorecard.employee.branch ? ` · ${scorecard.employee.branch}` : ''}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <StatusChip
            label={formatPeriod(scorecard.cycle.month, scorecard.cycle.year)}
            tone="primary"
          />
          <StatusChip
            label={scorecard.status === 'published' ? 'Published' : scorecard.status}
            tone="success"
          />
        </div>
      </Card>

      <section aria-label="Monthly performance scorecard" className="tablet:grid-cols-2 grid gap-3">
        <Card className="from-primary to-primary-hover text-text-on-primary flex min-h-36 flex-col justify-center bg-gradient-to-br p-5">
          <p className="text-caption text-text-on-primary/80 font-medium">Overall result</p>
          <p className="mt-1 text-4xl font-semibold tabular-nums">
            {displayScore(scorecard)}
            <span className="ml-1 text-xl">/ 100</span>
          </p>
        </Card>
        <Card className="flex min-w-0 flex-col justify-center p-5">
          <p className="text-caption text-text-secondary font-medium">How to read this result</p>
          <p className="text-body-sm text-text-primary mt-2 leading-relaxed">
            Each category is shown against its agreed maximum. The final score is capped at 100 and
            is published after HR finalizes the monthly review.
          </p>
        </Card>
      </section>

      <Card className="tablet:p-5 space-y-3 p-4">
        <div>
          <h2 className="text-h3 text-text-primary font-semibold">Score breakdown</h2>
          <p className="text-caption text-text-secondary mt-1">
            Your category results and the evidence used for each score.
          </p>
        </div>
        <div className="divide-border-subtle divide-y">
          {COMPONENTS.map(([key, label]) => {
            const component = scorecard.components[key]
            const score = component?.score == null ? null : Number(component.score)
            const maximum = component?.maximum ?? '0'
            return (
              <div
                key={key}
                className="flex min-w-0 flex-col gap-1 py-3 sm:flex-row sm:items-start sm:justify-between sm:gap-4"
              >
                <div className="min-w-0">
                  <h3 className="text-label text-text-primary font-semibold">{label}</h3>
                  {component?.status === 'pending' ? (
                    <p className="text-caption text-warning mt-1">
                      Awaiting required review or source data.
                    </p>
                  ) : null}
                  {key === 'daily_work' && component?.expected_report_days != null ? (
                    <p className="text-caption text-text-secondary mt-1">
                      {String(component.submitted_reports ?? 0)} of{' '}
                      {String(component.expected_report_days)} expected reports submitted
                    </p>
                  ) : null}
                  {key === 'attendance' && component?.required_days != null ? (
                    <p className="text-caption text-text-secondary mt-1">
                      {String(component.attended_days ?? 0)} of {String(component.required_days)}{' '}
                      required workdays attended
                    </p>
                  ) : null}
                </div>
                <span className="text-body-lg text-text-primary shrink-0 font-semibold tabular-nums">
                  {score == null ? '—' : score.toFixed(2)}{' '}
                  <span className="text-caption text-text-secondary font-normal">/ {maximum}</span>
                </span>
              </div>
            )
          })}
        </div>
      </Card>

      {scorecard.review_requests?.length ? (
        <Card className="tablet:p-5 space-y-3 p-4">
          <h2 className="text-h3 text-text-primary font-semibold">Scorecard review requests</h2>
          {scorecard.review_requests.map((request) => (
            <div key={request.id} className="bg-surface-muted rounded-control p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <StatusChip
                  label={request.status.replaceAll('_', ' ')}
                  tone={request.status === 'pending' ? 'warning' : 'neutral'}
                  dense
                />
                <time className="text-caption text-text-muted" dateTime={request.created_at}>
                  {new Date(request.created_at).toLocaleDateString()}
                </time>
              </div>
              <p className="text-body-sm text-text-primary mt-2 whitespace-pre-wrap">
                {request.reason}
              </p>
              {request.response ? (
                <p className="text-caption text-text-secondary border-border-subtle mt-2 border-t pt-2">
                  HR response: {request.response}
                </p>
              ) : null}
            </div>
          ))}
        </Card>
      ) : null}
    </div>
  )
}

export function MonthlyScorecardPage() {
  const search = useSearch({ from: '/_protected/hr/monthly-scorecard' }) as ScorecardSearch
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { showToast } = useToast()
  const [reviewReason, setReviewReason] = useState('')
  const sessionQuery = useQuery(authSessionQueryOptions())
  const session = sessionQuery.data
  const permissions = session?.permissions ?? {}
  const canView =
    hasPermission(permissions, 'monthly_scorecards', 'view') ||
    hasPermission(permissions, 'monthly_scorecards', 'view_own')
  const canRequestReview = hasPermission(permissions, 'monthly_scorecards', 'request_review')
  const scorecardQuery = useQuery({
    ...myMonthlyPerformanceScorecardOptions(search.year, search.month),
    enabled: Boolean(session && canView && session.employee.id),
  })
  const requestMutation = useMutation({
    mutationFn: () =>
      monthlyPerformanceScorecardsApi.requestReview(search.year, search.month, reviewReason.trim()),
    onSuccess: async () => {
      setReviewReason('')
      await queryClient.invalidateQueries({
        queryKey: monthlyPerformanceScorecardKeys.mine(search.year, search.month),
      })
      showToast({
        title: 'Review request sent',
        description: 'HR has been asked to review this scorecard.',
      })
    },
  })

  const updateSearch = (updates: Partial<ScorecardSearch>) =>
    void navigate({
      to: '/hr/monthly-scorecard',
      search: (previous: ScorecardSearch) => ({ ...previous, ...updates }),
      resetScroll: false,
    })

  if (sessionQuery.isError)
    return (
      <PageLayout title="Monthly scorecard">
        <ErrorState
          title="Your HR session could not be loaded"
          description="Retry loading your employee profile and scorecard access."
          error={sessionQuery.error}
          action={<Button onClick={() => void sessionQuery.refetch()}>Try again</Button>}
        />
      </PageLayout>
    )
  if (session && !canView)
    return (
      <PageLayout title="Monthly scorecard">
        <ErrorState
          title="You can’t view this scorecard"
          description="Your role does not have permission to view monthly scorecards."
        />
      </PageLayout>
    )
  if (scorecardQuery.isError && !scorecardQuery.data)
    return (
      <PageLayout
        title="Monthly scorecard"
        subtitle="Your published monthly performance and category breakdown."
        leading={<ChartNoAxesCombined className="size-5" aria-hidden="true" />}
      >
        <Card>
          <SectionErrorState
            title="Scorecard could not be loaded"
            description="Your selected period is unchanged. Retry to check the scorecard service."
            onRetry={() => void scorecardQuery.refetch()}
            error={scorecardQuery.error}
          />
        </Card>
      </PageLayout>
    )

  const scorecard = scorecardQuery.data
  const hasPendingReviewRequest = scorecard?.review_requests?.some(
    (request) => request.status === 'pending',
  )
  return (
    <PageLayout
      title="Monthly scorecard"
      subtitle="Your published monthly performance and category breakdown."
      leading={<ChartNoAxesCombined className="size-5" aria-hidden="true" />}
    >
      <div className="space-y-5">
        <Card className="tablet:flex-row tablet:items-end tablet:justify-between flex min-w-0 flex-col gap-4 p-4">
          <div className="min-w-0">
            <p className="text-overline text-primary font-semibold">Review period</p>
            <h2 className="text-h3 text-text-primary mt-1 font-semibold">
              {formatPeriod(search.month, search.year)}
            </h2>
            <p className="text-caption text-text-secondary mt-1">
              Only a finalized and published scorecard is visible here.
            </p>
          </div>
          <div className="phone:grid-cols-2 tablet:max-w-md grid w-full gap-3">
            <FormControl id="scorecard-month" label="Month">
              <DropdownSelect
                value={String(search.month)}
                options={MONTHS}
                onChange={(value) => updateSearch({ month: Number(value) })}
                aria-label="Select scorecard month"
              />
            </FormControl>
            <FormControl id="scorecard-year" label="Year">
              <DropdownSelect
                value={String(search.year)}
                options={years()}
                onChange={(value) => updateSearch({ year: Number(value) })}
                aria-label="Select scorecard year"
              />
            </FormControl>
          </div>
        </Card>
        {scorecardQuery.isPending ? (
          <div className="space-y-3" aria-label="Loading monthly scorecard">
            <Skeleton className="h-20 w-full" />
            <Skeleton className="h-52 w-full" />
            <Skeleton className="h-72 w-full" />
          </div>
        ) : scorecard?.status === 'not_published' ? (
          <Card>
            <EmptyState
              icon={<CalendarDays className="size-6" aria-hidden="true" />}
              title="Your scorecard isn’t published yet"
              description="You’ll be able to review the score and its breakdown here after HR completes and publishes the monthly cycle."
            />
          </Card>
        ) : scorecard?.status === 'excluded' ? (
          <Card>
            <EmptyState
              icon={<CalendarDays className="size-6" aria-hidden="true" />}
              title="No scorecard applies for this period"
              description="There were no scheduled workdays to score after approved leave and company closures."
            />
          </Card>
        ) : scorecard ? (
          <ScorecardBreakdown scorecard={scorecard} />
        ) : null}
        {scorecard?.status === 'published' && canRequestReview && !hasPendingReviewRequest ? (
          <Card className="tablet:flex-row tablet:items-end flex min-w-0 flex-col gap-3 p-4">
            <FormControl
              id="scorecard-review-reason"
              label="Ask HR to review this scorecard"
              description="Available for five business days after publication."
              className="min-w-0 flex-1"
            >
              <textarea
                className="border-border-subtle bg-surface text-text-primary placeholder:text-text-muted focus:border-primary focus:ring-primary/20 rounded-control text-body-sm min-h-24 w-full border px-3 py-2.5 outline-none focus:ring-2"
                value={reviewReason}
                onChange={(event) => setReviewReason(event.target.value)}
                maxLength={2000}
                placeholder="Describe the score or source record you would like HR to check."
              />
            </FormControl>
            <Button
              disabled={!reviewReason.trim() || requestMutation.isPending}
              onClick={() => requestMutation.mutate()}
            >
              <MessageSquareText className="size-4" aria-hidden="true" />
              Request review
            </Button>
          </Card>
        ) : null}
        {requestMutation.isError ? (
          <p role="alert" className="text-caption text-danger">
            {requestMutation.error.message}
          </p>
        ) : null}
      </div>
    </PageLayout>
  )
}
