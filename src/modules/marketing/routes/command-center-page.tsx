import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate, useSearch } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import {
  Activity,
  ArrowRight,
  ArrowUpRight,
  BadgeCheck,
  ChartNoAxesCombined,
  Check,
  CircleAlert,
  CircleCheck,
  Clock3,
  DollarSign,
  ListChecks,
  TrendingUp,
  Users,
  Zap,
} from 'lucide-react'

import { myMonthlyPerformanceScorecardOptions } from '@/modules/hr/monthly-performance-scorecards.queries'
import { DashboardPanel, DashboardPanelCard } from '@/modules/dashboard/dashboard-components'
import { authSessionQueryOptions, hasPermission } from '@/shared/auth/session'
import { ApiError } from '@/shared/api/api-error'
import { Alert } from '@/shared/ui/alert'
import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'
import { DropdownSelect } from '@/shared/ui/dropdown-select'
import { EmptyState, ErrorState, SectionErrorState, Skeleton } from '@/shared/ui/feedback-states'
import { PageLayout } from '@/shared/ui/page-layout'
import { ProgressBar } from '@/shared/ui/progress-bar'
import { StatusChip, type StatusTone } from '@/shared/ui/status-chip'
import {
  marketingOverviewApi,
  type RevenueCommandCenterDto,
} from '../features/overview/overview.api'
import {
  marketingOverviewQueries,
  marketingOverviewQueryKeys,
} from '../features/overview/overview.queries'
import {
  commandCenterPeriodRange,
  type MarketingCommandCenterPeriod,
  type MarketingCommandCenterSearch,
} from '../features/overview/overview.search'
import { createLeadReturnContext } from '../features/leads/lead-navigation'
import { MarketingMetricCard } from '../shared/marketing-metric-card'

const SCORECARD_ACTIONS = ['view_own', 'view'] as const
const REPORTING_PERIOD_OPTIONS = [
  { value: 'week', label: 'Last 7 days' },
  { value: 'month', label: 'Month to date' },
  { value: 'quarter', label: 'Last 90 days' },
] as const

function isReportingPeriod(value: string): value is MarketingCommandCenterPeriod {
  return REPORTING_PERIOD_OPTIONS.some((option) => option.value === value)
}

function canViewOwnScorecard(permissions: Record<string, string[]>): boolean {
  return SCORECARD_ACTIONS.some((action) =>
    hasPermission(permissions, 'monthly_scorecards', action),
  )
}

function money(value: string | number | null | undefined): string {
  if (value === null || value === undefined || value === '') return '—'
  const amount = Number(value)
  if (!Number.isFinite(amount)) return '—'
  return new Intl.NumberFormat('en-NG', {
    style: 'currency',
    currency: 'NGN',
    maximumFractionDigits: 0,
  }).format(amount)
}

function percent(value: string | number | null | undefined): string {
  if (value === null || value === undefined || value === '') return '—'
  const amount = Number(value)
  return Number.isFinite(amount) ? `${Math.round(amount)}%` : '—'
}

function shortDate(value: string | null | undefined): string {
  if (!value) return 'Date unavailable'
  const date = new Date(`${value.slice(0, 10)}T00:00:00`)
  return Number.isNaN(date.getTime())
    ? 'Date unavailable'
    : new Intl.DateTimeFormat('en-NG', { day: 'numeric', month: 'short', year: 'numeric' }).format(
        date,
      )
}

function healthTone(status: string): StatusTone {
  if (status === 'on_track') return 'success'
  if (status === 'at_risk') return 'warning'
  if (status === 'off_track') return 'danger'
  return 'neutral'
}

function healthLabel(status: string): string {
  if (status === 'on_track') return 'On track'
  if (status === 'at_risk') return 'At risk'
  if (status === 'off_track') return 'Off track'
  if (status === 'not_scored') return 'Target needed'
  return status.replaceAll('_', ' ')
}

function severityTone(severity: string): StatusTone {
  const normalized = severity.toLowerCase()
  if (['critical', 'high', 'red', 'urgent'].includes(normalized)) return 'danger'
  if (['breached', 'overdue', 'late'].includes(normalized)) return 'danger'
  if (['warning', 'medium', 'yellow', 'due_now', 'due_today', 'at_risk'].includes(normalized))
    return 'warning'
  if (['success', 'low', 'green'].includes(normalized)) return 'success'
  return 'neutral'
}

function kpiLabel(key: string, fallback: string): string {
  if (key === 'revenue_closed') return 'Won-lead value (estimate)'
  if (key === 'qualified_pipeline') return 'Qualified leads'
  return fallback
}

function kpiFoot(key: string, fallback: string): string {
  if (key === 'revenue_closed')
    return 'Estimated value of won leads; payments received are not included.'
  if (key === 'qualified_pipeline')
    return 'Qualified, proposal, negotiation, or won leads in this period.'
  return fallback
}

function kpiIcon(key: string): ReactNode {
  const iconClass = 'size-5'
  if (key === 'revenue_closed') return <DollarSign className={iconClass} aria-hidden="true" />
  if (key === 'weighted_forecast') return <TrendingUp className={iconClass} aria-hidden="true" />
  if (key === 'qualified_pipeline') return <Users className={iconClass} aria-hidden="true" />
  if (key === 'follow_up_compliance') return <Clock3 className={iconClass} aria-hidden="true" />
  if (key === 'daily_execution') return <Zap className={iconClass} aria-hidden="true" />
  return <Activity className={iconClass} aria-hidden="true" />
}

function RevenueMetric({
  label,
  value,
  foot,
  icon,
}: {
  label: string
  value: string
  foot: string
  icon: ReactNode
}) {
  return <MarketingMetricCard label={label} value={value} detail={foot} icon={icon} />
}

function CommandCenterSkeleton() {
  return (
    <div className="space-y-4" aria-label="Loading Command centre">
      <Card className="space-y-3 p-5">
        <Skeleton className="h-4 w-36" />
        <Skeleton className="h-9 w-56" />
        <Skeleton className="h-4 w-full max-w-xl" />
      </Card>
      <div className="phone:grid-cols-2 wide:grid-cols-5 grid gap-3">
        {Array.from({ length: 5 }, (_, index) => (
          <Card key={index} className="space-y-3 p-4">
            <Skeleton className="h-4 w-28" />
            <Skeleton className="h-8 w-32" />
            <Skeleton className="h-4 w-full" />
          </Card>
        ))}
      </div>
      <div className="desktop:grid-cols-2 grid gap-4">
        <Skeleton className="rounded-control h-64 w-full" />
        <Skeleton className="rounded-control h-64 w-full" />
      </div>
    </div>
  )
}

function HealthOverview({ data }: { data: RevenueCommandCenterDto }) {
  const score = Number(data.hero.commercial_health_score)
  const target = Number(data.hero.ninety_day_target)
  const forecast = Number(data.hero.weighted_forecast)
  const hasScore = data.hero.commercial_health_score !== null && Number.isFinite(score)
  const hasTarget = data.hero.ninety_day_target !== null && Number.isFinite(target) && target > 0
  const forecastCoverage =
    hasTarget && Number.isFinite(forecast) ? Math.min(100, (forecast / target) * 100) : null

  return (
    <Card
      role="region"
      aria-label="Commercial health overview"
      className="from-nav-area-marketing-soft/70 to-surface border-nav-area-marketing/20 tablet:p-6 phone:p-5 min-w-0 bg-gradient-to-br p-4"
      elevation="sm"
    >
      <div className="tablet:grid-cols-[minmax(0,1fr)_minmax(19rem,0.85fr)] grid min-w-0 items-center gap-5">
        <div className="flex min-w-0 items-start gap-4">
          <div className="bg-surface/80 rounded-surface flex size-16 shrink-0 flex-col items-center justify-center border border-white/70 shadow-sm">
            <span className="text-h2 text-text-primary font-semibold tabular-nums">
              {hasScore ? percent(data.hero.commercial_health_score) : '—'}
            </span>
            <span className="text-overline text-text-muted">Score</span>
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-overline text-nav-area-marketing font-semibold">
                Commercial health
              </p>
              <StatusChip
                label={healthLabel(data.hero.status)}
                tone={healthTone(data.hero.status)}
                dense
              />
            </div>
            <p className="text-caption text-text-secondary mt-1">
              {hasScore
                ? 'Health score across target progress, forecast coverage, follow-up, and daily execution.'
                : 'Set an active revenue target to calculate commercial health.'}
            </p>
            <ProgressBar
              className="mt-3 max-w-xl"
              label="Commercial health score"
              value={hasScore ? score : null}
              valueText={
                hasScore
                  ? `${percent(score)} commercial health`
                  : 'Commercial health is not scored until a revenue target is set'
              }
              fillClassName={
                data.hero.status === 'off_track'
                  ? 'bg-danger'
                  : data.hero.status === 'at_risk'
                    ? 'bg-warning'
                    : 'bg-nav-area-marketing'
              }
            />
            <p className="text-caption text-text-muted mt-2">
              Reporting period {shortDate(data.period.start)}–{shortDate(data.period.end)}
            </p>
          </div>
        </div>
        <dl className="rounded-surface bg-surface/80 grid min-w-0 grid-cols-2 gap-px overflow-hidden border border-white/70 shadow-sm">
          <div className="phone:p-4 min-w-0 p-3">
            <dt className="text-caption text-text-secondary">Target for period</dt>
            <dd className="text-label text-text-primary mt-1 truncate font-semibold tabular-nums">
              {hasTarget ? money(data.hero.ninety_day_target) : 'No target set'}
            </dd>
          </div>
          <div className="phone:p-4 min-w-0 p-3">
            <dt className="text-caption text-text-secondary">Weighted forecast</dt>
            <dd className="text-label text-text-primary mt-1 truncate font-semibold tabular-nums">
              {money(data.hero.weighted_forecast)}
            </dd>
            <p className="text-overline text-text-muted mt-1">
              {forecastCoverage === null
                ? hasTarget
                  ? 'Coverage unavailable'
                  : 'No revenue target set'
                : `${forecastCoverage.toFixed(0)}% of target`}
            </p>
          </div>
        </dl>
      </div>
      <div className="bg-surface/70 rounded-control mt-4 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 px-3 py-2.5">
        <span className="text-caption text-text-secondary shrink-0">Current focus</span>
        <span className="text-body-sm text-text-primary font-semibold break-words">
          {data.hero.primary_constraint}
        </span>
      </div>
    </Card>
  )
}

function PriorityPanel({
  rows,
  canComplete,
  pendingId,
  onToggle,
  actionError,
  onRetry,
}: {
  rows: RevenueCommandCenterDto['priorities']
  canComplete: boolean
  pendingId?: number
  onToggle: (row: RevenueCommandCenterDto['priorities'][number]) => void
  actionError?: unknown
  onRetry: () => void
}) {
  const completed = rows.filter((row) => row.done).length
  return (
    <DashboardPanel
      title="Revenue priorities"
      description="The daily actions guiding the team’s revenue work."
      icon={<ListChecks className="size-5" aria-hidden="true" />}
      action={<StatusChip label={`${completed} of ${rows.length} complete`} tone="neutral" dense />}
    >
      <DashboardPanelCard>
        {actionError ? (
          <SectionErrorState
            title="Priority was not updated"
            description="The action remains in its previous state. Retry when you’re ready."
            error={actionError}
            onRetry={onRetry}
          />
        ) : null}
        {rows.length ? (
          <ul className="divide-border-subtle divide-y">
            {rows.map((row, index) => (
              <li key={row.id} className="flex min-w-0 items-start gap-3 py-3 first:pt-0 last:pb-0">
                <span
                  className={`rounded-control mt-0.5 flex size-9 shrink-0 items-center justify-center ${row.done ? 'bg-success-subtle text-success-foreground' : 'bg-nav-area-marketing-soft text-nav-area-marketing'}`}
                  aria-hidden="true"
                >
                  {row.done ? (
                    <Check className="size-4" />
                  ) : (
                    <span className="text-caption font-semibold tabular-nums">{index + 1}</span>
                  )}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex min-w-0 flex-wrap items-center gap-2">
                    <h3
                      className={`text-label min-w-0 font-medium ${row.done ? 'text-text-secondary' : 'text-text-primary'}`}
                    >
                      {row.title}
                    </h3>
                    <StatusChip
                      label={row.done ? 'Complete' : row.severity.replaceAll('_', ' ')}
                      tone={row.done ? 'success' : severityTone(row.severity)}
                      dense
                    />
                  </div>
                  {row.meta ? (
                    <p className="text-caption text-text-secondary mt-1">{row.meta}</p>
                  ) : null}
                </div>
                {canComplete ? (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="shrink-0"
                    disabled={pendingId === row.id}
                    isLoading={pendingId === row.id}
                    aria-label={row.done ? `Reopen ${row.title}` : `Complete ${row.title}`}
                    onClick={() => onToggle(row)}
                  >
                    {row.done ? (
                      <CircleAlert className="size-4" aria-hidden="true" />
                    ) : (
                      <CircleCheck className="size-4" aria-hidden="true" />
                    )}
                    <span className="phone:inline hidden">{row.done ? 'Reopen' : 'Complete'}</span>
                  </Button>
                ) : null}
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState
            title="No priorities scheduled"
            description="Daily focus items will appear here when they are set."
            icon={<ListChecks className="size-6" aria-hidden="true" />}
            className="min-h-32 py-5"
          />
        )}
      </DashboardPanelCard>
    </DashboardPanel>
  )
}

function SpeedToLeadPanel({
  userId,
  canViewLead,
  returnTo,
}: {
  userId: number
  canViewLead: boolean
  returnTo: string
}) {
  const queue = useQuery({ ...marketingOverviewQueries.speedToLead(userId) })
  return (
    <DashboardPanel
      title="Speed-to-lead queue"
      description="Leads that need a response or follow-up action."
      icon={<Clock3 className="size-5" aria-hidden="true" />}
      action={
        queue.data ? <StatusChip label={`${queue.data.length} to review`} dense /> : undefined
      }
    >
      <DashboardPanelCard>
        {queue.isPending ? (
          <div className="space-y-3" aria-label="Loading speed-to-lead queue">
            {Array.from({ length: 3 }, (_, index) => (
              <Skeleton key={index} className="h-14 w-full" />
            ))}
          </div>
        ) : queue.isError && !queue.data ? (
          <SectionErrorState
            title="Speed-to-lead queue could not load"
            error={queue.error}
            description="The other Command centre panels are still available."
            onRetry={() => void queue.refetch()}
          />
        ) : (
          <>
            {queue.isError && queue.data ? (
              <Alert tone="warning" role="status" title="Showing saved queue data">
                The latest queue update failed. Retry to check the current lead status.
                <Button
                  variant="outline"
                  size="sm"
                  className="ml-2"
                  onClick={() => void queue.refetch()}
                >
                  Try again
                </Button>
              </Alert>
            ) : null}
            {queue.data?.length ? (
              <ul className="space-y-2">
                {queue.data.slice(0, 6).map((lead, index) => {
                  const content = (
                    <div className="flex min-w-0 items-start gap-3">
                      <span className="bg-nav-area-marketing-soft text-nav-area-marketing rounded-control text-caption flex size-9 shrink-0 items-center justify-center font-semibold tabular-nums">
                        {String(index + 1).padStart(2, '0')}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex min-w-0 flex-wrap items-center gap-2">
                          <span className="text-label text-text-primary min-w-0 truncate font-semibold">
                            {lead.full_name}
                          </span>
                          <StatusChip
                            label={lead.sla_status.replaceAll('_', ' ')}
                            tone={severityTone(lead.sla_status)}
                            dense
                          />
                        </div>
                        <p className="text-caption text-text-secondary mt-1">
                          {[
                            lead.division,
                            lead.source,
                            lead.assigned_to_name
                              ? `Owner: ${lead.assigned_to_name}`
                              : 'Unassigned',
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </p>
                        <p className="text-caption text-text-muted mt-1 break-words">
                          {lead.recommended_action}
                        </p>
                      </div>
                      {canViewLead ? (
                        <ArrowUpRight
                          className="text-text-muted mt-1 size-4 shrink-0"
                          aria-hidden="true"
                        />
                      ) : null}
                    </div>
                  )
                  return (
                    <li key={lead.lead_id}>
                      {canViewLead ? (
                        <Link
                          to="/marketing/leads-detail"
                          search={{
                            id: String(lead.lead_id),
                            returnTo,
                          }}
                          className="bg-surface-muted/60 hover:bg-nav-area-marketing-soft focus-visible:shadow-focus-ring focus-visible:ring-nav-area-marketing rounded-control block border border-transparent p-3 transition-colors outline-none focus-visible:ring-2"
                        >
                          {content}
                        </Link>
                      ) : (
                        <div className="bg-surface-muted/60 rounded-control border-border-subtle border p-3">
                          {content}
                        </div>
                      )}
                    </li>
                  )
                })}
              </ul>
            ) : (
              <EmptyState
                title="Your response queue is clear"
                description="New or high-priority leads will appear here when they need attention."
                icon={<Clock3 className="size-6" aria-hidden="true" />}
                className="min-h-32 py-5"
              />
            )}
            {queue.data && queue.data.length > 6 ? (
              <p className="text-caption text-text-muted border-border-subtle border-t pt-3">
                Showing 6 of {queue.data.length} leads that need attention.
              </p>
            ) : null}
          </>
        )}
      </DashboardPanelCard>
    </DashboardPanel>
  )
}

function FunnelPanel({ data }: { data: RevenueCommandCenterDto }) {
  const labels: Record<string, string> = {
    discovery: 'Leads captured',
    evaluation: 'Qualified or later',
    intent: 'Proposal or negotiation',
    purchase: 'Won leads',
  }
  const stages = data.funnel.filter((stage) => labels[stage.stage])
  const max = Math.max(0, ...stages.map((stage) => stage.number))
  return (
    <DashboardPanel
      title="Period funnel"
      description={`Lead counts from ${shortDate(data.period.start)} to ${shortDate(data.period.end)}.`}
      icon={<ChartNoAxesCombined className="size-5" aria-hidden="true" />}
    >
      <DashboardPanelCard>
        {stages.length ? (
          <ol className="space-y-3">
            {stages.map((stage) => (
              <li
                key={stage.stage}
                className="grid min-w-0 grid-cols-[minmax(7rem,0.9fr)_minmax(0,2fr)_2.5rem] items-center gap-3"
              >
                <span className="text-caption text-text-secondary min-w-0 truncate">
                  {labels[stage.stage]}
                </span>
                <ProgressBar
                  label={`${labels[stage.stage]} share of period funnel`}
                  value={max > 0 ? (stage.number / max) * 100 : 0}
                  fillClassName="bg-nav-area-marketing"
                />
                <span className="bg-surface-muted text-label text-text-primary rounded-control px-2 py-1 text-right font-semibold tabular-nums">
                  {stage.number.toLocaleString('en-NG')}
                </span>
              </li>
            ))}
          </ol>
        ) : (
          <EmptyState
            title="No funnel counts available"
            description="Funnel information is unavailable for this period."
            className="min-h-32 py-5"
          />
        )}
      </DashboardPanelCard>
    </DashboardPanel>
  )
}

function ActivityScorecardPanel({ userId }: { userId: number }) {
  const scorecard = useQuery({ ...marketingOverviewQueries.activityScorecard(userId) })
  return (
    <DashboardPanel
      title="Daily activity by role"
      description="Today’s actions, lead follow-up, and response performance by role."
      icon={<Activity className="size-5" aria-hidden="true" />}
    >
      <DashboardPanelCard>
        {scorecard.isPending ? (
          <div className="space-y-3" aria-label="Loading activity scorecard">
            {Array.from({ length: 3 }, (_, index) => (
              <Skeleton key={index} className="h-16 w-full" />
            ))}
          </div>
        ) : scorecard.isError && !scorecard.data ? (
          <SectionErrorState
            title="Activity scorecard could not load"
            error={scorecard.error}
            description="The other Command centre panels are still available."
            onRetry={() => void scorecard.refetch()}
          />
        ) : (
          <>
            {scorecard.isError && scorecard.data ? (
              <Alert tone="warning" role="status" title="Showing saved activity data">
                The latest update failed. Retry to load the current activity summary.
                <Button
                  variant="outline"
                  size="sm"
                  className="ml-2"
                  onClick={() => void scorecard.refetch()}
                >
                  Try again
                </Button>
              </Alert>
            ) : null}
            {scorecard.data?.length ? (
              <ul className="space-y-3">
                {scorecard.data.map((row, index) => (
                  <li
                    key={`${row.role}-${index}`}
                    className="bg-surface-muted/60 rounded-control border-border-subtle min-w-0 border p-3"
                  >
                    <div className="flex min-w-0 items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <h3 className="text-label text-text-primary truncate font-semibold">
                          {row.role}
                        </h3>
                        <ProgressBar
                          className="mt-2 max-w-sm"
                          label={`${row.role} daily performance`}
                          value={row.score}
                          valueText={`${row.score}% daily performance`}
                          fillClassName={
                            row.score >= 80
                              ? 'bg-success'
                              : row.score >= 50
                                ? 'bg-warning'
                                : 'bg-danger'
                          }
                        />
                      </div>
                      <StatusChip
                        label={`${row.score}%`}
                        tone={row.score >= 80 ? 'success' : row.score >= 50 ? 'warning' : 'danger'}
                        dense
                      />
                    </div>
                    <p className="text-caption text-text-secondary mt-3 break-words">
                      {row.actual}
                    </p>
                    <p className="text-caption text-text-muted bg-surface rounded-control mt-2 px-3 py-2 break-words">
                      <span className="font-semibold">Focus:</span> {row.manager_focus}
                    </p>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState
                title="No team activity yet"
                description="Activity appears as actions are completed and lead interactions are logged."
                icon={<Activity className="size-6" aria-hidden="true" />}
                className="min-h-32 py-5"
              />
            )}
          </>
        )}
      </DashboardPanelCard>
    </DashboardPanel>
  )
}

function PersonalPerformanceCard({ year, month }: { year: number; month: number }) {
  const scorecard = useQuery({ ...myMonthlyPerformanceScorecardOptions(year, month) })
  const published = scorecard.data?.status === 'published'
  const scoreValue = Number(scorecard.data?.overall_score)
  const score = Number.isFinite(scoreValue) ? scoreValue.toFixed(1) : '—'
  const periodLabel = new Intl.DateTimeFormat('en-NG', { month: 'long', year: 'numeric' }).format(
    new Date(year, month - 1, 1),
  )

  return (
    <Card
      role="region"
      aria-labelledby="personal-performance-heading"
      className="border-nav-area-marketing/20 tablet:p-5 min-w-0 p-4"
    >
      <div className="flex min-w-0 flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          <span className="bg-nav-area-marketing-soft text-nav-area-marketing rounded-control flex size-10 shrink-0 items-center justify-center">
            <BadgeCheck className="size-5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="text-overline text-nav-area-marketing font-semibold">My performance</p>
            <h2
              id="personal-performance-heading"
              className="text-h3 text-text-primary mt-1 font-semibold"
            >
              {scorecard.data?.employee.name || 'Personal scorecard'}
            </h2>
            {scorecard.isPending ? (
              <Skeleton className="mt-2 h-4 w-44" />
            ) : scorecard.isError && !scorecard.data ? (
              <p className="text-caption text-text-secondary mt-1">
                Your scorecard is temporarily unavailable.
              </p>
            ) : published ? (
              <p className="text-caption text-text-secondary mt-1">
                Published result for {periodLabel}
              </p>
            ) : (
              <p className="text-caption text-text-secondary mt-1">
                {scorecard.data?.status === 'excluded'
                  ? `No scorecard applies for ${periodLabel}.`
                  : `The ${periodLabel} scorecard has not been published.`}
              </p>
            )}
          </div>
        </div>
        <div className="flex min-w-0 flex-wrap items-center gap-3 sm:justify-end">
          {scorecard.isPending ? (
            <Skeleton className="h-10 w-20" />
          ) : published ? (
            <p className="text-h2 text-text-primary font-semibold tabular-nums">
              {score}
              <span className="text-caption text-text-secondary ml-1 font-normal">/ 100</span>
            </p>
          ) : null}
          <Link
            to="/hr/monthly-scorecard"
            search={{ year, month }}
            className="focus-visible:shadow-focus-ring text-caption text-nav-area-marketing rounded-control hover:bg-nav-area-marketing-soft focus-visible:ring-nav-area-marketing inline-flex min-h-10 items-center gap-2 px-3 font-semibold outline-none focus-visible:ring-2"
          >
            My Scorecard <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        </div>
      </div>
      {scorecard.isError ? (
        <SectionErrorState
          className="mt-4"
          title="Personal scorecard could not load"
          error={scorecard.error}
          onRetry={() => void scorecard.refetch()}
        />
      ) : null}
    </Card>
  )
}

function displaySummaryError(error: unknown): string {
  if (error instanceof ApiError && error.status === 403)
    return 'You no longer have permission to view revenue execution.'
  return 'The revenue summary could not be loaded. Other permitted panels remain available.'
}

export function MarketingCommandCenterPage() {
  const navigate = useNavigate({ from: '/marketing/dashboard' })
  const search = useSearch({
    from: '/_protected/marketing/dashboard',
  }) as MarketingCommandCenterSearch
  const selectedPeriod = isReportingPeriod(search.period) ? search.period : 'month'
  const sessionQuery = useQuery(authSessionQueryOptions())
  const queryClient = useQueryClient()
  const session = sessionQuery.data
  const permissions = session?.permissions ?? {}
  const canViewRevenue = Boolean(session && hasPermission(permissions, 'revenue_execution', 'view'))
  const canViewScorecard = Boolean(
    session && session.employee.id && canViewOwnScorecard(permissions),
  )
  const canCompleteActions = Boolean(
    session && hasPermission(permissions, 'revenue_execution', 'complete'),
  )
  const canViewLead = Boolean(session && hasPermission(permissions, 'leads', 'view'))
  const userId = session?.user.id ?? 0
  const periodRange = commandCenterPeriodRange(selectedPeriod)
  const now = new Date()
  const year = now.getFullYear()
  const month = now.getMonth() + 1

  const commandCenter = useQuery({
    ...marketingOverviewQueries.commandCenter(userId, periodRange),
    enabled: canViewRevenue,
  })
  const actionMutation = useMutation({
    mutationFn: (input: { id: number; done: boolean }) =>
      input.done
        ? marketingOverviewApi.reopenAction(input.id)
        : marketingOverviewApi.completeAction(input.id),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: marketingOverviewQueryKeys.commandCenters(userId),
        }),
        queryClient.invalidateQueries({
          queryKey: marketingOverviewQueryKeys.activityScorecard(userId),
        }),
      ])
    },
  })

  const allowed = canViewRevenue || canViewScorecard

  return (
    <PageLayout
      title="Command centre"
      subtitle="Revenue health, pipeline signals, and today’s execution in one view."
      leading={<ChartNoAxesCombined className="size-5" aria-hidden="true" />}
      actionsInline
      toolbar={
        canViewRevenue ? (
          <div className="space-y-2">
            <div className="phone:max-w-xs w-full">
              <DropdownSelect
                id="command-center-period"
                label="Reporting period"
                value={selectedPeriod}
                options={[...REPORTING_PERIOD_OPTIONS]}
                onChange={(value) => {
                  if (!isReportingPeriod(value)) return
                  void navigate({
                    to: '/marketing/dashboard',
                    search: (previous: MarketingCommandCenterSearch) => ({
                      ...previous,
                      period: value,
                    }),
                    resetScroll: false,
                  })
                }}
              />
            </div>
            <p className="text-caption text-text-secondary">
              Closed revenue, targets, and the lead funnel use this period. Active pipeline,
              follow-up compliance, response queue, daily priorities, and today’s activity remain
              current.
            </p>
          </div>
        ) : null
      }
    >
      {!session && sessionQuery.isError ? (
        <ErrorState
          title="Your access could not be checked"
          description="Retry loading your session and permission set before opening the Command centre."
          error={sessionQuery.error}
        />
      ) : !session && sessionQuery.isPending ? (
        <CommandCenterSkeleton />
      ) : !allowed ? (
        <ErrorState
          title="You don’t have access to these Command centre sections"
          description="Ask an administrator for revenue execution or personal scorecard access."
        />
      ) : (
        <div className="space-y-4">
          {canViewRevenue ? (
            <>
              {commandCenter.isPending ? (
                <CommandCenterSkeleton />
              ) : commandCenter.isError && !commandCenter.data ? (
                <Card>
                  <SectionErrorState
                    title="Command centre summary could not load"
                    description={displaySummaryError(commandCenter.error)}
                    error={commandCenter.error}
                    onRetry={() => void commandCenter.refetch()}
                  />
                </Card>
              ) : commandCenter.data ? (
                <>
                  {commandCenter.isError ? (
                    <Alert tone="warning" role="status" title="Showing saved Command centre data">
                      {displaySummaryError(commandCenter.error)}
                      <Button
                        variant="outline"
                        size="sm"
                        className="ml-2"
                        onClick={() => void commandCenter.refetch()}
                      >
                        Try again
                      </Button>
                    </Alert>
                  ) : commandCenter.isFetching ? (
                    <p className="text-caption text-text-muted" role="status" aria-live="polite">
                      Updating current revenue data…
                    </p>
                  ) : null}
                  <HealthOverview data={commandCenter.data} />
                  <section
                    aria-label="Revenue indicators"
                    className="phone:grid-cols-2 tablet:grid-cols-3 desktop:grid-cols-4 wide:grid-cols-5 grid min-w-0 gap-3"
                  >
                    {commandCenter.data.kpi_cards.map((kpi) => {
                      return (
                        <RevenueMetric
                          key={kpi.key}
                          label={kpiLabel(kpi.key, kpi.label)}
                          value={kpi.display_value || String(kpi.value)}
                          foot={kpiFoot(kpi.key, kpi.foot)}
                          icon={kpiIcon(kpi.key)}
                        />
                      )
                    })}
                  </section>
                  <div className="desktop:grid-cols-2 grid min-w-0 gap-4">
                    <PriorityPanel
                      rows={commandCenter.data.priorities}
                      canComplete={canCompleteActions}
                      pendingId={
                        actionMutation.isPending ? actionMutation.variables?.id : undefined
                      }
                      onToggle={(row) => actionMutation.mutate({ id: row.id, done: row.done })}
                      actionError={actionMutation.error}
                      onRetry={() => {
                        const variables = actionMutation.variables
                        if (variables) actionMutation.mutate(variables)
                      }}
                    />
                    <SpeedToLeadPanel
                      userId={userId}
                      canViewLead={canViewLead}
                      returnTo={createLeadReturnContext('/marketing/dashboard', search)}
                    />
                  </div>
                  <div className="desktop:grid-cols-2 grid min-w-0 gap-4">
                    <FunnelPanel data={commandCenter.data} />
                    <ActivityScorecardPanel userId={userId} />
                  </div>
                  {commandCenter.data.executive_risks.some((risk) =>
                    ['forecast_gap', 'overdue_lead_leakage'].includes(risk.key),
                  ) ? (
                    <DashboardPanel
                      title="Current revenue risks"
                      description="Risks backed by the active forecast and lead follow-up data."
                      icon={<CircleAlert className="size-5" aria-hidden="true" />}
                    >
                      <DashboardPanelCard>
                        <ul className="tablet:grid-cols-2 grid gap-3">
                          {commandCenter.data.executive_risks
                            .filter((risk) =>
                              ['forecast_gap', 'overdue_lead_leakage'].includes(risk.key),
                            )
                            .map((risk) => (
                              <li
                                key={risk.key}
                                className="bg-surface-muted/70 rounded-control border-border-subtle flex min-w-0 items-start gap-3 border p-3"
                              >
                                <CircleAlert
                                  className="text-warning mt-0.5 size-4 shrink-0"
                                  aria-hidden="true"
                                />
                                <div className="min-w-0">
                                  <p className="text-label text-text-primary font-semibold">
                                    {risk.title}
                                  </p>
                                  <p className="text-caption text-text-secondary mt-1">
                                    {risk.copy}
                                  </p>
                                </div>
                              </li>
                            ))}
                        </ul>
                      </DashboardPanelCard>
                    </DashboardPanel>
                  ) : null}
                </>
              ) : null}
            </>
          ) : (
            <Card>
              <EmptyState
                icon={<ChartNoAxesCombined className="size-6" aria-hidden="true" />}
                title="Revenue sections are not available to your role"
                description="Your personal scorecard is available below. Ask an administrator for revenue execution access to see the operational dashboard."
              />
            </Card>
          )}

          {canViewScorecard ? <PersonalPerformanceCard year={year} month={month} /> : null}
        </div>
      )}
    </PageLayout>
  )
}
