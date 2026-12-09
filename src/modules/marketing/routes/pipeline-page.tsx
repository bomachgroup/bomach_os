import { useEffect, useState, type ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link, useNavigate, useSearch } from '@tanstack/react-router'
import { ArrowUpRight, CircleAlert, Clock3, Search, Users } from 'lucide-react'

import { authSessionQueryOptions, hasPermission } from '@/shared/auth/session'
import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'
import { DatePickerField } from '@/shared/ui/date-picker-field'
import { DropdownSelect } from '@/shared/ui/dropdown-select'
import { Alert } from '@/shared/ui/alert'
import { EmptyState, ErrorState, Skeleton } from '@/shared/ui/feedback-states'
import { FormControl, TextInput } from '@/shared/ui/form-control'
import { PageLayout } from '@/shared/ui/page-layout'
import { StatusChip, type StatusTone } from '@/shared/ui/status-chip'
import {
  LEAD_DIVISIONS,
  LEAD_STAGES,
  type LeadPipelineCardDto,
  type LeadPipelineColumnDto,
  type LeadStage,
  type PipelineSearchParams,
} from '../features/pipeline/pipeline.api'
import { marketingPipelineQueries } from '../features/pipeline/pipeline.queries'
import { createLeadReturnContext } from '../features/leads/lead-navigation'
import { type MarketingPipelineSearch } from '../features/pipeline/pipeline.search'

const stageNames: Record<LeadStage, string> = {
  new: 'New',
  contacted: 'Contacted',
  qualified: 'Qualified',
  proposal_sent: 'Proposal sent',
  negotiation: 'Negotiation',
  won: 'Won',
  lost: 'Lost',
  dormant: 'Dormant',
}

function money(value: string | number | null | undefined): string {
  const amount = Number(value)
  if (!Number.isFinite(amount)) return '—'
  return new Intl.NumberFormat('en-NG', {
    style: 'currency',
    currency: 'NGN',
    maximumFractionDigits: 0,
  }).format(amount)
}

function priorityTone(priority: string): StatusTone {
  if (priority.toLowerCase() === 'hot') return 'danger'
  if (priority.toLowerCase() === 'warm') return 'warning'
  return 'neutral'
}

function shortDate(value: string | null): string {
  if (!value) return 'No follow-up set'
  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? 'Follow-up date unavailable'
    : new Intl.DateTimeFormat('en-NG', { day: 'numeric', month: 'short' }).format(date)
}

function LeadCard({
  lead,
  canView,
  returnTo,
}: {
  lead: LeadPipelineCardDto
  canView: boolean
  returnTo: string
}) {
  const content = (
    <>
      <div className="flex min-w-0 items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <h3 className="text-label text-text-primary font-semibold break-words">{lead.lead}</h3>
          <p className="text-caption text-text-secondary mt-1 break-words">
            {lead.source_label || 'Source not recorded'}
          </p>
        </div>
        {canView ? (
          <ArrowUpRight className="text-text-muted size-4 shrink-0" aria-hidden="true" />
        ) : null}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        <StatusChip dense label={lead.division_label} tone="primary" />
        {lead.priority ? (
          <StatusChip dense label={lead.priority} tone={priorityTone(lead.priority)} />
        ) : null}
        {lead.is_sla_breached ? <StatusChip dense label="SLA overdue" tone="danger" /> : null}
        {lead.is_stale && !lead.is_sla_breached ? (
          <StatusChip dense label="Stale" tone="warning" />
        ) : null}
      </div>
      <dl className="rounded-control border-border-subtle bg-surface-muted/70 mt-3 grid min-w-0 grid-cols-2 divide-x border">
        <div className="min-w-0 px-2.5 py-2">
          <dt className="text-overline text-text-muted">Estimated value</dt>
          <dd className="text-body-sm text-text-primary mt-1 truncate font-semibold">
            {money(lead.estimated_value)}
          </dd>
        </div>
        <div className="border-border-subtle min-w-0 px-2.5 py-2">
          <dt className="text-overline text-text-muted">Next follow-up</dt>
          <dd className="text-caption text-text-secondary mt-1 font-medium break-words">
            {shortDate(lead.next_follow_up_at)}
          </dd>
        </div>
      </dl>
      <div className="rounded-control bg-surface-muted/70 mt-3 min-w-0 px-3 py-2.5">
        <p className="text-overline text-text-muted font-semibold">Next action</p>
        <p className="text-caption text-text-secondary mt-1 line-clamp-2 break-words">
          {lead.next_action || 'No next action recorded'}
        </p>
      </div>
      {!canView ? (
        <p className="text-caption text-text-muted mt-3">
          Lead details are not included in your access.
        </p>
      ) : null}
    </>
  )

  return canView ? (
    <Link
      to="/marketing/leads-detail"
      search={{ id: String(lead.id), returnTo }}
      className="rounded-control border-border-subtle bg-surface shadow-elevation-sm hover:border-nav-area-marketing/50 focus-visible:shadow-focus-ring block min-w-0 border p-3 transition-colors focus-visible:outline-none"
    >
      {content}
    </Link>
  ) : (
    <article className="rounded-control border-border-subtle bg-surface shadow-elevation-sm min-w-0 border p-3">
      {content}
    </article>
  )
}

function PipelineColumn({
  column,
  canView,
  returnTo,
}: {
  column: LeadPipelineColumnDto
  canView: boolean
  returnTo: string
}) {
  return (
    <section aria-labelledby={`pipeline-${column.status}`} className="min-w-0 space-y-2.5">
      <header className="rounded-control border-border-subtle bg-surface-muted flex min-w-0 items-center justify-between gap-2 border px-3 py-2.5">
        <div className="flex min-w-0 items-center gap-2">
          <span className="bg-nav-area-marketing size-2 shrink-0 rounded-full" aria-hidden="true" />
          <h2
            id={`pipeline-${column.status}`}
            className="text-label text-text-primary truncate font-semibold"
          >
            {column.label || stageNames[column.status]}
          </h2>
        </div>
        <span className="text-caption bg-surface text-text-secondary rounded-pill shrink-0 px-2 py-0.5 font-semibold">
          {column.count}
        </span>
      </header>
      {column.cards.length ? (
        <div className="space-y-2.5">
          {column.cards.map((lead) => (
            <LeadCard key={lead.id} lead={lead} canView={canView} returnTo={returnTo} />
          ))}
        </div>
      ) : (
        <div className="rounded-control border-border-subtle text-caption text-text-muted border border-dashed px-3 py-4 text-center">
          No leads in this stage
        </div>
      )}
    </section>
  )
}

function Metric({
  label,
  value,
  icon,
  tone = 'text-nav-area-marketing',
}: {
  label: string
  value: string | number
  icon: ReactNode
  tone?: string
}) {
  return (
    <Card className="flex min-w-0 items-center gap-3 p-4">
      <span
        className={`bg-nav-area-marketing-soft ${tone} rounded-control flex size-10 shrink-0 items-center justify-center`}
      >
        {icon}
      </span>
      <div className="min-w-0">
        <p className="text-caption text-text-secondary truncate">{label}</p>
        <p className="text-h3 text-text-primary mt-0.5 truncate font-semibold">{value}</p>
      </div>
    </Card>
  )
}

export function MarketingPipelinePage() {
  const search = useSearch({ from: '/_protected/marketing/pipeline' }) as MarketingPipelineSearch
  const navigate = useNavigate()
  const sessionQuery = useQuery(authSessionQueryOptions())
  const session = sessionQuery.data
  const userId = session?.user.id ?? 0
  const employeeId = session?.employee.employee_id ?? ''
  const canList = Boolean(session && hasPermission(session.permissions, 'leads', 'list'))
  const canView = Boolean(session && hasPermission(session.permissions, 'leads', 'view'))
  const filters: PipelineSearchParams = {
    division: search.division,
    q: search.q,
    priority: search.priority,
    sla: search.sla,
    dateFrom: search.dateFrom,
    dateTo: search.dateTo,
  }
  const pipeline = useQuery({
    ...marketingPipelineQueries.list(userId, employeeId, filters),
    enabled: canList,
  })
  const [searchDraftState, setSearchDraftState] = useState({
    routeQuery: search.q,
    value: search.q,
  })
  const searchDraft = searchDraftState.routeQuery === search.q ? searchDraftState.value : search.q

  function setSearchDraft(value: string) {
    setSearchDraftState({ routeQuery: search.q, value })
  }

  useEffect(() => {
    const q = searchDraft.trim().slice(0, 120)
    if (q === search.q) return
    const timer = window.setTimeout(() => {
      void navigate({
        to: '/marketing/pipeline',
        search: (previous: MarketingPipelineSearch) => ({ ...previous, q }),
        replace: true,
        resetScroll: false,
      })
    }, 250)
    return () => window.clearTimeout(timer)
  }, [navigate, search.q, searchDraft])

  function updateSearch(patch: Partial<MarketingPipelineSearch>) {
    void navigate({
      to: '/marketing/pipeline',
      search: (previous: MarketingPipelineSearch) => ({ ...previous, ...patch }),
      resetScroll: false,
    })
  }

  function clearFilters() {
    setSearchDraft('')
    void navigate({
      to: '/marketing/pipeline',
      search: () => ({ division: '', q: '', priority: '', sla: '', dateFrom: '', dateTo: '' }),
    })
  }

  const columns = pipeline.data?.columns ?? []
  const returnTo = createLeadReturnContext('/marketing/pipeline', search)
  const metrics = pipeline.data?.summary
  const invalidDateRange = Boolean(
    search.dateFrom && search.dateTo && search.dateFrom > search.dateTo,
  )
  const hasActiveFilters = Boolean(
    search.q ||
    search.division ||
    search.priority ||
    search.sla ||
    search.dateFrom ||
    search.dateTo,
  )

  return (
    <PageLayout
      title="CRM pipeline"
      subtitle="Track qualified leads from first contact through close."
      leading={<Users className="text-nav-area-marketing size-5" aria-hidden="true" />}
      actionsInline
    >
      <div className="space-y-5">
        <Card className="space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-overline text-nav-area-marketing font-semibold">
                Marketing &amp; Sales
              </p>
              <h2 className="text-h2 text-text-primary mt-1 font-semibold">Pipeline overview</h2>
              <p className="text-body-sm text-text-secondary mt-1">
                Leads and stage totals follow your assigned and branch access.
              </p>
            </div>
            {metrics ? (
              <p className="text-body-sm text-text-secondary" aria-live="polite">
                {metrics.total_leads} {metrics.total_leads === 1 ? 'lead' : 'leads'}
                {pipeline.isPlaceholderData ? (
                  <span className="ml-2">Applying filters…</span>
                ) : pipeline.isFetching ? (
                  <span className="ml-2">Refreshing…</span>
                ) : null}
              </p>
            ) : null}
          </div>
          <div className="tablet:grid-cols-2 wide:grid-cols-4 grid gap-3">
            <label
              className="text-control-label text-text-secondary block space-y-1.5 font-bold"
              htmlFor="pipeline-search"
            >
              Search leads
              <span className="relative block">
                <Search
                  className="text-text-muted absolute top-1/2 left-3 size-4 -translate-y-1/2"
                  aria-hidden="true"
                />
                <TextInput
                  id="pipeline-search"
                  type="search"
                  maxLength={120}
                  className="pl-9"
                  placeholder="Name, phone, email or location"
                  value={searchDraft}
                  onChange={(event) => setSearchDraft(event.target.value)}
                />
              </span>
            </label>
            <DropdownSelect
              label="Division"
              value={search.division}
              options={[{ value: '', label: 'All divisions' }, ...LEAD_DIVISIONS]}
              onChange={(division) => updateSearch({ division })}
            />
            <DropdownSelect
              label="Priority"
              value={search.priority}
              options={[
                { value: '', label: 'All priorities' },
                { value: 'hot', label: 'Hot' },
                { value: 'warm', label: 'Warm' },
                { value: 'nurture', label: 'Nurture' },
              ]}
              onChange={(priority) => updateSearch({ priority })}
            />
            <DropdownSelect
              label="First response SLA"
              value={search.sla}
              options={[
                { value: '', label: 'All response times' },
                { value: 'breach', label: 'Overdue response' },
                { value: 'safe', label: 'Within response target' },
              ]}
              onChange={(sla) => updateSearch({ sla })}
            />
          </div>
          <div className="tablet:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] tablet:items-end grid gap-3">
            <FormControl id="pipeline-date-from" label="Created from" className="min-w-0">
              <DatePickerField
                max={search.dateTo || undefined}
                value={search.dateFrom}
                clearable
                onValueChange={(dateFrom) => updateSearch({ dateFrom })}
              />
            </FormControl>
            <FormControl id="pipeline-date-to" label="Created to" className="min-w-0">
              <DatePickerField
                min={search.dateFrom || undefined}
                value={search.dateTo}
                clearable
                onValueChange={(dateTo) => updateSearch({ dateTo })}
              />
            </FormControl>
            {hasActiveFilters ? (
              <Button size="sm" variant="outline" onClick={clearFilters}>
                Clear filters
              </Button>
            ) : null}
          </div>
          {invalidDateRange ? (
            <Alert tone="danger" role="alert" title="Check the date range">
              The start date must be on or before the end date.
            </Alert>
          ) : null}
        </Card>

        {metrics && !pipeline.isError ? (
          <div className="phone:grid-cols-2 wide:grid-cols-4 grid gap-3">
            <Metric
              label="Total leads"
              value={metrics.total_leads}
              icon={<Users className="size-5" aria-hidden="true" />}
            />
            <Metric
              label="Response SLA overdue"
              value={metrics.overdue_count}
              icon={<CircleAlert className="size-5" aria-hidden="true" />}
              tone="text-danger"
            />
            <Metric
              label="Active pipeline value"
              value={money(metrics.active_pipeline_value)}
              icon={<ArrowUpRight className="size-5" aria-hidden="true" />}
            />
            <Metric
              label="Won conversion"
              value={`${Number(metrics.conversion_rate || 0).toLocaleString('en-NG')}%`}
              icon={<Clock3 className="size-5" aria-hidden="true" />}
              tone="text-success"
            />
          </div>
        ) : pipeline.isPending ? (
          <div
            className="phone:grid-cols-2 wide:grid-cols-4 grid gap-3"
            aria-label="Loading pipeline summary"
          >
            {Array.from({ length: 4 }, (_, index) => (
              <Card key={index} className="space-y-3 p-4">
                <Skeleton className="h-4 w-28" />
                <Skeleton className="h-7 w-24" />
              </Card>
            ))}
          </div>
        ) : null}

        {pipeline.isError && !pipeline.data ? (
          <Card>
            <ErrorState
              title="Pipeline could not load"
              error={pipeline.error}
              action={
                <Button variant="outline" onClick={() => void pipeline.refetch()}>
                  Try again
                </Button>
              }
            />
          </Card>
        ) : null}
        {pipeline.isError && pipeline.data ? (
          <Alert tone="warning" role="status" title="Showing saved pipeline data">
            {pipeline.isPlaceholderData
              ? 'The filtered results could not load. The previous result set remains visible; retry when your connection is ready.'
              : 'The latest update failed. Your current results remain visible; retry when your connection is ready.'}
            <Button
              variant="outline"
              size="sm"
              className="ml-3"
              onClick={() => void pipeline.refetch()}
            >
              Try again
            </Button>
          </Alert>
        ) : null}

        {pipeline.isPending ? (
          <div
            className="tablet:grid-cols-2 wide:grid-cols-4 grid gap-4"
            aria-label="Loading pipeline stages"
          >
            {LEAD_STAGES.map((stage) => (
              <div key={stage} className="space-y-2">
                <Skeleton className="h-11 w-full" />
                <Skeleton className="h-36 w-full" />
              </div>
            ))}
          </div>
        ) : null}

        {pipeline.data && columns.length > 0 ? (
          metrics?.total_leads === 0 ? (
            <Card>
              <EmptyState
                title="No leads match these filters"
                description="Adjust the division, priority, response time or date range to see more leads."
                icon={<Users className="size-6" aria-hidden="true" />}
                action={
                  hasActiveFilters ? (
                    <Button variant="outline" onClick={clearFilters}>
                      Clear filters
                    </Button>
                  ) : undefined
                }
              />
            </Card>
          ) : (
            <div className="tablet:grid-cols-2 wide:grid-cols-4 grid min-w-0 gap-4">
              {columns.map((column) => (
                <PipelineColumn
                  key={column.status}
                  column={column}
                  canView={canView}
                  returnTo={returnTo}
                />
              ))}
            </div>
          )
        ) : null}

        {pipeline.data && columns.length === 0 ? (
          <Card>
            <EmptyState
              title="Pipeline stages are unavailable"
              description="The server returned no stage definitions. Try again shortly."
              action={
                <Button variant="outline" onClick={() => void pipeline.refetch()}>
                  Try again
                </Button>
              }
            />
          </Card>
        ) : null}
      </div>
    </PageLayout>
  )
}
