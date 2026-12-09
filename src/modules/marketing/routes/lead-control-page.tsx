import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate, useSearch } from '@tanstack/react-router'
import {
  AlertTriangle,
  ArrowUpRight,
  Check,
  RotateCcw,
  Search,
  Sparkles,
  Users,
} from 'lucide-react'

import { authSessionQueryOptions, hasPermission } from '@/shared/auth/session'
import { presentError } from '@/shared/errors'
import { useToast } from '@/shared/feedback/use-toast'
import { Alert } from '@/shared/ui/alert'
import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'
import { Dialog } from '@/shared/ui/dialog'
import { DropdownSelect } from '@/shared/ui/dropdown-select'
import { EmptyState, ErrorState, Skeleton } from '@/shared/ui/feedback-states'
import { FormControl, TextInput } from '@/shared/ui/form-control'
import { ResponsivePageActionLabel } from '@/shared/ui/page-header'
import { PageLayout } from '@/shared/ui/page-layout'
import { StatusChip } from '@/shared/ui/status-chip'
import {
  LEAD_DIVISIONS,
  type LeadControlRowDto,
  type LeadListSearchParams,
} from '../features/leads/leads.api'
import { marketingLeadsApi } from '../features/leads/leads.api'
import { marketingLeadsQueryKeys, marketingLeadsQueries } from '../features/leads/leads.queries'
import { marketingPipelineQueryKeys } from '../features/pipeline/pipeline.queries'
import { createLeadReturnContext } from '../features/leads/lead-navigation'
import { marketingOverviewQueryKeys } from '../features/overview/overview.queries'
import { type LeadControlSearch } from '../features/leads/leads.search'

const filterOptions = [
  { value: 'all', label: 'All current leads' },
  { value: 'hot', label: 'Hot leads' },
  { value: 'breach', label: 'Response SLA breaches' },
  { value: 'stale', label: 'Stale leads' },
  { value: 'reactivate', label: 'Reactivation opportunities' },
]

function rowTone(row: LeadControlRowDto): 'danger' | 'warning' | 'primary' | 'neutral' {
  if (row.sla_status === 'breached') return 'danger'
  if (row.sla_status === 'due_now') return 'warning'
  if (row.priority?.toLowerCase() === 'hot') return 'primary'
  return 'neutral'
}

export function MarketingLeadControlPage() {
  const search = useSearch({ from: '/_protected/marketing/lead-control' }) as LeadControlSearch
  const navigate = useNavigate()
  const sessionQuery = useQuery(authSessionQueryOptions())
  const session = sessionQuery.data
  const userId = session?.user.id ?? 0
  const employeeId = session?.employee.employee_id ?? ''
  const canView = Boolean(
    session && hasPermission(session.permissions, 'revenue_execution', 'view'),
  )
  const canManage = Boolean(
    session && hasPermission(session.permissions, 'revenue_execution', 'update'),
  )
  const canListCampaigns = Boolean(
    session && hasPermission(session.permissions, 'marketing_campaigns', 'list'),
  )
  const queryClient = useQueryClient()
  const toast = useToast()
  const [searchDraft, setSearchDraft] = useState(search.q)
  const [pendingAction, setPendingAction] = useState<'assign' | 'repair' | null>(null)
  const [actionError, setActionError] = useState('')
  const params: LeadListSearchParams = {
    search: search.q,
    filter: search.filter,
    division: search.division,
    branchId: search.branchId,
    assignedToId: search.assignedToId,
    limit: 100,
  }
  const queueQuery = useQuery({
    ...marketingLeadsQueries.control(userId, employeeId, params),
    enabled: canView,
  })
  const routingQuery = useQuery({
    ...marketingLeadsQueries.routingOptions(userId, employeeId),
    enabled: canListCampaigns,
  })
  const queue = queueQuery.data
  const rows = queue?.rows ?? []
  const kpiCards = queue?.kpi_cards ?? []
  const scoringModel = queue?.scoring_model ?? []
  const qualificationChecklist = queue?.qualification_checklist ?? []
  const scoringTotal = scoringModel.reduce((total, factor) => total + factor.points, 0)
  const requiredQuestions = qualificationChecklist.filter((item) => item.status === 'required')
  const beforeSqlQuestions = qualificationChecklist.filter((item) => item.status !== 'required')
  const availableBranches = routingQuery.data?.branches ?? []
  const mutation = useMutation({
    mutationFn: async (action: 'assign' | 'repair') => {
      const branchId = search.branchId ? Number(search.branchId) : undefined
      return action === 'assign'
        ? marketingLeadsApi.autoAssign(branchId)
        : marketingLeadsApi.repairNextActions(branchId)
    },
    onSuccess: async (result, action) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: marketingLeadsQueryKeys.all }),
        queryClient.invalidateQueries({ queryKey: marketingPipelineQueryKeys.all }),
        queryClient.invalidateQueries({ queryKey: marketingOverviewQueryKeys.all }),
      ])
      setPendingAction(null)
      setActionError('')
      const description =
        action === 'assign' && 'assigned_count' in result
          ? `${result.assigned_count} assigned · ${result.skipped_count} skipped.`
          : 'repaired_count' in result
            ? `${result.repaired_count} updated · ${result.skipped_count} skipped.`
            : 'The action completed.'
      toast.showToast({
        title: action === 'assign' ? 'Lead assignment completed' : 'Next actions updated',
        description,
        tone: 'success',
      })
    },
    onError: (error) => setActionError(presentError(error, 'form-submit').message),
  })

  function updateSearch(patch: Partial<LeadControlSearch>) {
    setSearchDraft(patch.q ?? search.q)
    void navigate({
      to: '/marketing/lead-control',
      search: (previous: LeadControlSearch) => ({ ...previous, ...patch }),
    })
  }

  function submitSearch(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    updateSearch({ q: searchDraft.trim().slice(0, 120) })
  }

  const pageActions = canManage ? (
    <div className="flex flex-wrap gap-2">
      <Button
        variant="outline"
        size="sm"
        aria-label="Repair next lead actions"
        className="max-[480px]:text-caption max-[480px]:min-h-9 max-[480px]:px-3 max-[361px]:size-9 max-[361px]:px-0"
        onClick={() => {
          setActionError('')
          setPendingAction('repair')
        }}
        leadingIcon={<RotateCcw className="size-4" aria-hidden="true" />}
      >
        <ResponsivePageActionLabel full="Repair next actions" compact="Repair" />
      </Button>
      <Button
        size="sm"
        aria-label="Auto-assign leads"
        className="max-[480px]:text-caption max-[480px]:min-h-9 max-[480px]:px-3 max-[361px]:size-9 max-[361px]:px-0"
        onClick={() => {
          setActionError('')
          setPendingAction('assign')
        }}
        leadingIcon={<Users className="size-4" aria-hidden="true" />}
      >
        <ResponsivePageActionLabel full="Auto-assign leads" compact="Assign" />
      </Button>
    </div>
  ) : null

  return (
    <PageLayout
      title="Lead control tower"
      subtitle="Review the current response and follow-up queue."
      leading={<AlertTriangle className="text-nav-area-marketing size-5" aria-hidden="true" />}
      actionsInline
      actions={pageActions}
    >
      <div className="space-y-5">
        <Card className="space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-h2 text-text-primary font-semibold">Current lead queue</h2>
              <p className="text-body-sm text-text-secondary mt-1">
                Prioritised from current lead status, response SLA, and score.
              </p>
            </div>
            <span className="text-caption bg-surface-muted text-text-secondary rounded-pill px-3 py-1.5 font-medium">
              {queueQuery.isPending
                ? 'Loading queue'
                : queueQuery.isError && !queue
                  ? 'Queue unavailable'
                  : `${queue?.count ?? 0} matching`}
            </span>
          </div>
          <form onSubmit={submitSearch} className="tablet:grid-cols-2 wide:grid-cols-4 grid gap-3">
            <FormControl id="lead-control-search" label="Search current leads">
              <div className="relative">
                <Search
                  className="text-text-muted pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2"
                  aria-hidden="true"
                />
                <TextInput
                  value={searchDraft}
                  className="pl-9"
                  placeholder="Name, phone, email or notes"
                  onChange={(event) => setSearchDraft(event.target.value)}
                />
              </div>
            </FormControl>
            <DropdownSelect
              label="Queue filter"
              value={search.filter}
              options={filterOptions}
              onChange={(filter) => updateSearch({ filter: filter as LeadControlSearch['filter'] })}
            />
            <DropdownSelect
              label="Division"
              value={search.division}
              options={[{ value: '', label: 'All divisions' }, ...LEAD_DIVISIONS]}
              onChange={(division) => updateSearch({ division })}
            />
            {availableBranches.length ? (
              <DropdownSelect
                label="Branch scope"
                value={search.branchId}
                options={[
                  { value: '', label: 'All permitted branches' },
                  ...availableBranches.map((branch) => ({
                    value: String(branch.id),
                    label: branch.name,
                  })),
                ]}
                onChange={(branchId) => updateSearch({ branchId })}
              />
            ) : null}
            <div className="wide:col-span-4 flex flex-wrap justify-end gap-2">
              <Button type="submit" variant="outline">
                Apply search
              </Button>
              {search.q || search.filter !== 'all' || search.division || search.branchId ? (
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => {
                    setSearchDraft('')
                    updateSearch({
                      q: '',
                      filter: 'all',
                      division: '',
                      branchId: '',
                      assignedToId: '',
                    })
                  }}
                >
                  Clear filters
                </Button>
              ) : null}
            </div>
          </form>
          {routingQuery.isError ? (
            <p className="text-caption text-text-muted" role="status">
              Branch filters are unavailable; the queue remains within your backend access scope.
            </p>
          ) : null}
        </Card>

        {queueQuery.isError && !queue ? (
          <Card>
            <ErrorState
              title="Lead queue could not load"
              error={queueQuery.error}
              action={
                <Button variant="outline" onClick={() => void queueQuery.refetch()}>
                  Try again
                </Button>
              }
            />
          </Card>
        ) : null}
        {queueQuery.isPending ? (
          <div
            className="tablet:grid-cols-2 wide:grid-cols-4 grid gap-3"
            aria-label="Loading queue summary"
          >
            {Array.from({ length: 4 }, (_, index) => (
              <Skeleton key={index} className="h-28 w-full" />
            ))}
          </div>
        ) : kpiCards.length ? (
          <section
            aria-label="Lead queue summary"
            className="tablet:grid-cols-2 wide:grid-cols-4 grid gap-3"
          >
            {kpiCards.map((card) => (
              <Card key={card.key} className="flex min-w-0 items-start gap-3">
                <span className="bg-nav-area-marketing-soft text-nav-area-marketing rounded-control flex size-10 shrink-0 items-center justify-center">
                  <Users className="size-5" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-caption text-text-secondary">{card.label}</p>
                  <p className="text-h3 text-text-primary mt-1 font-semibold">
                    {card.display_value ?? card.value}
                  </p>
                  <p className="text-caption text-text-muted mt-1">{card.foot}</p>
                </div>
              </Card>
            ))}
          </section>
        ) : null}

        <Card className="min-w-0 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-h2 text-text-primary font-semibold">Leads needing attention</h2>
              <p className="text-body-sm text-text-secondary mt-1">
                Open a record to review contact details and log the real outcome.
              </p>
            </div>
            <span className="text-caption text-text-muted">Showing up to 100</span>
          </div>
          {queueQuery.isPending ? (
            <div className="space-y-3" aria-label="Loading current queue">
              {Array.from({ length: 5 }, (_, index) => (
                <Skeleton key={index} className="h-24 w-full" />
              ))}
            </div>
          ) : queueQuery.isError && !queue ? null : rows.length ? (
            <ul className="space-y-3">
              {rows.map((row) => (
                <li key={row.id}>
                  <article className="rounded-control border-border-subtle bg-surface shadow-elevation-sm hover:border-nav-area-marketing/40 min-w-0 border p-4 transition-colors">
                    <div className="flex min-w-0 items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <h3 className="text-label text-text-primary font-semibold break-words">
                          {row.lead}
                        </h3>
                        <p className="text-caption text-text-secondary mt-1 break-words">
                          {[row.division_display, row.source_display, row.owner]
                            .filter(Boolean)
                            .join(' · ')}
                        </p>
                      </div>
                      <StatusChip
                        dense
                        className="max-w-[46%] shrink-0"
                        label={row.sla_label || row.sla_status || 'Status unavailable'}
                        tone={rowTone(row)}
                      />
                    </div>

                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <StatusChip dense label={`${row.score} score`} tone="neutral" />
                      {row.priority ? (
                        <StatusChip
                          dense
                          label={row.priority}
                          tone={row.priority.toLowerCase() === 'hot' ? 'danger' : 'primary'}
                        />
                      ) : null}
                    </div>

                    <div className="rounded-control bg-surface-muted mt-3 min-w-0 p-3">
                      <p className="text-overline text-text-muted font-semibold">Next action</p>
                      <p className="text-body-sm text-text-primary mt-1 break-words">
                        {row.next_action || 'No next action recorded'}
                      </p>
                    </div>

                    <div className="border-border-subtle mt-3 flex flex-wrap items-center justify-between gap-3 border-t pt-3">
                      <p className="text-caption text-text-muted min-w-0">
                        {row.age_days} {row.age_days === 1 ? 'day' : 'days'} in register
                        <span aria-hidden="true"> · </span>
                        <span className="text-text-secondary">{row.stage_label}</span>
                      </p>
                      <Link
                        to="/marketing/leads-detail"
                        search={{
                          id: String(row.id),
                          returnTo: createLeadReturnContext('/marketing/lead-control', search),
                        }}
                        aria-label={`Open lead details for ${row.lead}`}
                        className="rounded-control focus-visible:shadow-focus-ring border-border-strong text-text-primary hover:bg-surface-muted text-caption ml-auto inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-2 border px-3 font-semibold focus-visible:outline-none max-[480px]:px-3 max-[361px]:size-11 max-[361px]:px-0"
                      >
                        <ArrowUpRight className="size-4" aria-hidden="true" />
                        <span className="max-[480px]:hidden">Open lead</span>
                        <span className="hidden max-[480px]:inline max-[361px]:hidden">Open</span>
                      </Link>
                    </div>
                  </article>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState
              title="No leads in this queue"
              description="No current leads match the selected queue filters."
            />
          )}
          {queueQuery.isError && queue ? (
            <p className="text-caption text-text-muted" role="status">
              Showing saved queue data. The latest refresh failed.
            </p>
          ) : null}
        </Card>

        {queue ? (
          <div className="tablet:grid-cols-2 grid min-w-0 gap-4">
            <Card className="min-w-0 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-start gap-3">
                  <span className="bg-nav-area-marketing-soft text-nav-area-marketing rounded-control flex size-10 shrink-0 items-center justify-center">
                    <Sparkles className="size-5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <h2 className="text-label text-text-primary font-semibold">
                      How lead score is calculated
                    </h2>
                    <p className="text-caption text-text-secondary mt-1">Current score factors</p>
                  </div>
                </div>
                <span className="text-caption bg-nav-area-marketing-soft text-nav-area-marketing rounded-pill shrink-0 px-2.5 py-1 font-semibold">
                  {scoringTotal}% total
                </span>
              </div>
              <p className="text-body-sm text-text-secondary">
                Each lead’s score reflects the current value calculated from these system factors.
              </p>
              {scoringModel.length ? (
                <ul className="space-y-2.5">
                  {scoringModel.map((factor) => {
                    const weight = Math.max(0, Math.min(100, factor.points))
                    return (
                      <li
                        key={factor.name}
                        className="rounded-control border-border-subtle bg-surface-muted/70 flex min-w-0 items-start gap-3 border p-3"
                      >
                        <span className="bg-surface text-nav-area-marketing rounded-control text-label shadow-elevation-sm flex size-12 shrink-0 items-center justify-center font-semibold">
                          {factor.points}%
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="text-body-sm text-text-primary font-semibold">
                            {factor.name}
                          </p>
                          <p className="text-caption text-text-secondary mt-1 break-words">
                            {factor.copy}
                          </p>
                          <div
                            className="bg-nav-area-marketing-soft mt-2 h-1.5 overflow-hidden rounded-full"
                            aria-hidden="true"
                          >
                            <div
                              className="bg-nav-area-marketing h-full rounded-full"
                              style={{ width: `${weight}%` }}
                            />
                          </div>
                        </div>
                      </li>
                    )
                  })}
                </ul>
              ) : (
                <p className="text-caption text-text-muted rounded-control bg-surface-muted p-3">
                  Scoring guidance is not available right now.
                </p>
              )}
            </Card>
            <Card className="min-w-0 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-overline text-nav-area-marketing font-semibold">
                    Qualification
                  </p>
                  <h2 className="text-label text-text-primary mt-1 font-semibold">
                    Qualification guidance
                  </h2>
                </div>
                <span className="text-caption bg-surface-muted text-text-secondary rounded-pill shrink-0 px-2.5 py-1 font-medium">
                  {qualificationChecklist.length}{' '}
                  {qualificationChecklist.length === 1 ? 'prompt' : 'prompts'}
                </span>
              </div>
              <p className="text-body-sm text-text-secondary">
                Use these prompts when qualifying a lead. They are guidance, not saved answers.
              </p>
              {qualificationChecklist.length ? (
                <div className="space-y-4">
                  {[
                    { title: 'Required', questions: requiredQuestions },
                    { title: 'Before SQL', questions: beforeSqlQuestions },
                  ].map((group) =>
                    group.questions.length ? (
                      <section key={group.title} aria-label={`${group.title} questions`}>
                        <div className="mb-2 flex items-center justify-between gap-3">
                          <h3 className="text-caption text-text-secondary font-semibold">
                            {group.title}
                          </h3>
                          <span className="text-overline text-text-muted">
                            {group.questions.length}
                          </span>
                        </div>
                        <ul className="rounded-control border-border-subtle divide-border-subtle divide-y border">
                          {group.questions.map((item) => (
                            <li
                              key={item.label}
                              className="flex min-w-0 items-start gap-3 px-3 py-2.5"
                            >
                              <span className="bg-nav-area-marketing-soft text-nav-area-marketing mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full">
                                <Check className="size-3" aria-hidden="true" />
                              </span>
                              <span className="text-body-sm text-text-primary min-w-0 break-words">
                                {item.label}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </section>
                    ) : null,
                  )}
                </div>
              ) : (
                <p className="text-caption text-text-muted rounded-control bg-surface-muted p-3">
                  Qualification prompts are not available right now.
                </p>
              )}
            </Card>
          </div>
        ) : null}
        <div className="flex justify-end">
          <Link
            to="/marketing/pipeline"
            className="rounded-control focus-visible:shadow-focus-ring text-nav-area-marketing text-label inline-flex min-h-11 items-center justify-center gap-2 px-4 py-2 font-semibold focus-visible:outline-none"
          >
            Open CRM pipeline
            <ArrowUpRight className="size-4" aria-hidden="true" />
          </Link>
        </div>
      </div>

      <Dialog
        open={pendingAction !== null}
        onOpenChange={(open) => {
          if (!open && !mutation.isPending) setPendingAction(null)
        }}
        title={
          pendingAction === 'assign'
            ? 'Auto-assign eligible leads?'
            : 'Repair missing next actions?'
        }
        description="The backend applies its current eligibility rules to your permitted scope."
        size="sm"
        fitContent
        compactOnMobile
        dismissDisabled={mutation.isPending}
        footer={
          <>
            <Button
              variant="outline"
              disabled={mutation.isPending}
              onClick={() => setPendingAction(null)}
            >
              Cancel
            </Button>
            <Button
              isLoading={mutation.isPending}
              onClick={() => pendingAction && mutation.mutate(pendingAction)}
            >
              {pendingAction === 'assign' ? 'Assign eligible leads' : 'Repair next actions'}
            </Button>
          </>
        }
      >
        <Alert tone="warning" title="This is a bulk update">
          {search.branchId
            ? `The action is limited to ${availableBranches.find((item) => String(item.id) === search.branchId)?.name ?? 'the selected branch'}.`
            : 'The action applies within your full permitted scope.'}{' '}
          It can affect leads outside the visible search and queue filters. The result will show how
          many records changed and were skipped.
        </Alert>
        {actionError ? (
          <Alert tone="danger" title="Queue action was not completed" role="alert">
            {actionError} Your queue has not been changed.
          </Alert>
        ) : null}
      </Dialog>
    </PageLayout>
  )
}
