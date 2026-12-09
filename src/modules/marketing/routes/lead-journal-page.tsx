import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link, useNavigate, useSearch } from '@tanstack/react-router'
import { ArrowUpRight, Search, UserPlus, UserRound } from 'lucide-react'

import { authSessionQueryOptions, hasPermission } from '@/shared/auth/session'
import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'
import { DatePickerField } from '@/shared/ui/date-picker-field'
import { DropdownSelect } from '@/shared/ui/dropdown-select'
import { EmptyState, ErrorState, Skeleton } from '@/shared/ui/feedback-states'
import { FormControl, TextInput } from '@/shared/ui/form-control'
import { ResponsivePageActionLabel } from '@/shared/ui/page-header'
import { PageLayout } from '@/shared/ui/page-layout'
import { StatusChip } from '@/shared/ui/status-chip'
import { createLeadReturnContext } from '../features/leads/lead-navigation'
import {
  LEAD_DIVISIONS,
  LEAD_SOURCES,
  LEAD_STATUSES,
  type LeadListParams,
} from '../features/leads/leads.api'
import { marketingLeadsQueries } from '../features/leads/leads.queries'
import { type LeadJournalSearch } from '../features/leads/leads.search'

const PAGE_SIZE = 20

function statusTone(status: string): 'success' | 'danger' | 'warning' | 'primary' | 'neutral' {
  if (status === 'won') return 'success'
  if (status === 'lost' || status === 'dormant') return 'neutral'
  if (status === 'new') return 'primary'
  return 'warning'
}

export function MarketingLeadJournalPage() {
  const search = useSearch({ from: '/_protected/marketing/lead-journal' }) as LeadJournalSearch
  const navigate = useNavigate()
  const sessionQuery = useQuery(authSessionQueryOptions())
  const session = sessionQuery.data
  const userId = session?.user.id ?? 0
  const employeeId = session?.employee.employee_id ?? ''
  const canList = Boolean(session && hasPermission(session.permissions, 'leads', 'list'))
  const canView = Boolean(session && hasPermission(session.permissions, 'leads', 'view'))
  const canCreate = Boolean(session && hasPermission(session.permissions, 'leads', 'create'))
  const canListCampaigns = Boolean(
    session && hasPermission(session.permissions, 'marketing_campaigns', 'list'),
  )
  const [searchDraftState, setSearchDraftState] = useState({
    routeQuery: search.q,
    value: search.q,
  })
  const searchDraft = searchDraftState.routeQuery === search.q ? searchDraftState.value : search.q
  const filters: LeadListParams = {
    search: search.q,
    status: search.status,
    division: search.division,
    source: search.source,
    branchId: search.branchId,
    assignedToId: search.assignedToId,
    dateFrom: search.dateFrom,
    dateTo: search.dateTo,
    limit: PAGE_SIZE,
    offset: (search.page - 1) * PAGE_SIZE,
  }
  const listQuery = useQuery({
    ...marketingLeadsQueries.list(userId, employeeId, filters),
    enabled: canList,
  })
  const routingQuery = useQuery({
    ...marketingLeadsQueries.routingOptions(userId, employeeId),
    enabled: canListCampaigns,
  })
  const rows = listQuery.data?.items ?? []
  const count = listQuery.data?.count ?? 0
  const pageCount = Math.max(1, Math.ceil(count / PAGE_SIZE))
  const invalidRange = Boolean(search.dateFrom && search.dateTo && search.dateFrom > search.dateTo)

  useEffect(() => {
    const q = searchDraft.trim().slice(0, 120)
    if (q === search.q) return
    const timer = window.setTimeout(() => {
      void navigate({
        to: '/marketing/lead-journal',
        search: (previous: LeadJournalSearch) => ({ ...previous, q, page: 1 }),
        replace: true,
        resetScroll: false,
      })
    }, 250)
    return () => window.clearTimeout(timer)
  }, [navigate, search.q, searchDraft])

  function updateSearch(patch: Partial<LeadJournalSearch>) {
    void navigate({
      to: '/marketing/lead-journal',
      search: (previous: LeadJournalSearch) => ({ ...previous, ...patch }),
      resetScroll: false,
    })
  }

  function clearFilters() {
    setSearchDraftState({ routeQuery: '', value: '' })
    void navigate({
      to: '/marketing/lead-journal',
      search: () => ({
        q: '',
        status: '',
        division: '',
        source: '',
        branchId: '',
        assignedToId: '',
        dateFrom: '',
        dateTo: '',
        page: 1,
        selectedId: '',
      }),
      resetScroll: false,
    })
  }

  return (
    <PageLayout
      title="Lead 360 journal"
      subtitle="Review lead records and follow-up history in your access scope."
      actionsInline
      leading={<UserRound className="text-nav-area-marketing size-5" aria-hidden="true" />}
      actions={
        canCreate ? (
          <Link
            to="/marketing/new-lead"
            aria-label="Register lead"
            className="rounded-control focus-visible:shadow-focus-ring bg-primary text-label text-text-on-primary hover:bg-primary-hover max-[480px]:text-caption inline-flex min-h-11 items-center justify-center gap-2 px-4 py-2 font-semibold transition-colors focus-visible:outline-none max-[480px]:min-h-9 max-[480px]:px-3 max-[361px]:size-9 max-[361px]:px-0"
          >
            <UserPlus className="size-4" aria-hidden="true" />
            <ResponsivePageActionLabel full="Register lead" compact="Register" />
          </Link>
        ) : undefined
      }
    >
      <div className="space-y-5">
        <Card className="space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-h2 text-text-primary font-semibold">Lead register</h2>
              <p className="text-body-sm text-text-secondary mt-1">
                Search and filter current lead records.
              </p>
            </div>
            <span className="text-caption bg-surface-muted text-text-secondary rounded-pill px-3 py-1.5 font-medium">
              {listQuery.isPending
                ? 'Loading leads'
                : listQuery.isError && !listQuery.data
                  ? 'Leads unavailable'
                  : `${count} ${count === 1 ? 'lead' : 'leads'}`}
            </span>
          </div>
          <div className="tablet:grid-cols-2 wide:grid-cols-4 grid min-w-0 gap-3">
            <FormControl id="lead-journal-search" label="Search leads" className="wide:col-span-1">
              <div className="relative">
                <Search
                  className="text-text-muted pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2"
                  aria-hidden="true"
                />
                <TextInput
                  value={searchDraft}
                  placeholder="Name, phone, email or notes"
                  className="pl-9"
                  onChange={(event) =>
                    setSearchDraftState({ routeQuery: search.q, value: event.target.value })
                  }
                />
              </div>
            </FormControl>
            <DropdownSelect
              label="Lead status"
              value={search.status}
              options={[{ value: '', label: 'All statuses' }, ...LEAD_STATUSES]}
              onChange={(status) => updateSearch({ status, page: 1 })}
            />
            <DropdownSelect
              label="Division"
              value={search.division}
              options={[{ value: '', label: 'All divisions' }, ...LEAD_DIVISIONS]}
              onChange={(division) => updateSearch({ division, page: 1 })}
            />
            <DropdownSelect
              label="Lead source"
              value={search.source}
              options={[{ value: '', label: 'All sources' }, ...LEAD_SOURCES]}
              onChange={(source) => updateSearch({ source, page: 1 })}
            />
            {routingQuery.data?.branches.length ? (
              <DropdownSelect
                label="Branch"
                value={search.branchId}
                options={[
                  { value: '', label: 'All permitted branches' },
                  ...routingQuery.data.branches.map((branch) => ({
                    value: String(branch.id),
                    label: branch.name,
                  })),
                ]}
                onChange={(branchId) => updateSearch({ branchId, page: 1 })}
              />
            ) : null}
            {routingQuery.data?.assignees.length ? (
              <DropdownSelect
                label="Assigned to"
                value={search.assignedToId}
                options={[
                  { value: '', label: 'All assignees' },
                  ...routingQuery.data.assignees.map((assignee) => ({
                    value: String(assignee.id),
                    label: assignee.name,
                  })),
                ]}
                onChange={(assignedToId) => updateSearch({ assignedToId, page: 1 })}
              />
            ) : null}
            <FormControl id="lead-journal-start" label="Created from">
              <DatePickerField
                value={search.dateFrom}
                onValueChange={(dateFrom) => updateSearch({ dateFrom, page: 1 })}
                clearable
              />
            </FormControl>
            <FormControl id="lead-journal-end" label="Created through">
              <DatePickerField
                value={search.dateTo}
                onValueChange={(dateTo) => updateSearch({ dateTo, page: 1 })}
                clearable
              />
            </FormControl>
          </div>
          <div className="flex flex-wrap justify-end gap-2">
            <Button size="sm" variant="outline" onClick={clearFilters}>
              Clear filters
            </Button>
          </div>
          {invalidRange ? (
            <p className="text-body-sm text-danger" role="alert">
              The end date must be on or after the start date.
            </p>
          ) : null}
          {routingQuery.isError ? (
            <p className="text-caption text-text-muted" role="status">
              Branch and assignee filters are unavailable; records remain limited by your backend
              access scope.
            </p>
          ) : null}
        </Card>

        {listQuery.isError && !listQuery.data ? (
          <Card>
            <ErrorState
              title="Lead register could not load"
              error={listQuery.error}
              action={
                <Button variant="outline" onClick={() => void listQuery.refetch()}>
                  Try again
                </Button>
              }
            />
          </Card>
        ) : null}

        <Card className="min-w-0 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-h2 text-text-primary font-semibold">Recent leads</h2>
            {listQuery.isFetching && !listQuery.isPending ? (
              <span className="text-caption text-text-muted">Updating…</span>
            ) : null}
          </div>
          {listQuery.isError && listQuery.data ? (
            <p className="text-caption text-text-muted" role="status">
              Showing saved results. The latest refresh failed.
            </p>
          ) : null}
          {listQuery.isPending ? (
            <div className="space-y-3" aria-label="Loading lead records">
              {Array.from({ length: 5 }, (_, index) => (
                <Skeleton key={index} className="h-20 w-full" />
              ))}
            </div>
          ) : listQuery.isError && !listQuery.data ? null : rows.length ? (
            <ul className="space-y-3">
              {rows.map((lead) => {
                const card = (
                  <>
                    <div className="flex min-w-0 items-start justify-between gap-3">
                      <div className="flex min-w-0 items-start gap-3">
                        <span className="bg-nav-area-marketing-soft text-nav-area-marketing rounded-control mt-0.5 flex size-10 shrink-0 items-center justify-center">
                          <UserRound className="size-5" aria-hidden="true" />
                        </span>
                        <div className="min-w-0">
                          <h3 className="text-label text-text-primary font-semibold break-words">
                            {lead.full_name}
                          </h3>
                          <p className="text-caption text-text-secondary mt-1 truncate">
                            {[lead.phone, lead.email].filter(Boolean).join(' · ') ||
                              'No contact details recorded'}
                          </p>
                        </div>
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-1.5">
                        <StatusChip
                          dense
                          label={lead.status_display || lead.status}
                          tone={statusTone(lead.status)}
                        />
                        {lead.is_sla_breached ? (
                          <StatusChip dense label="SLA overdue" tone="danger" />
                        ) : null}
                      </div>
                    </div>
                    <div className="border-border-subtle mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t pt-3">
                      <p className="text-caption text-text-secondary min-w-0 break-words">
                        {[
                          lead.division_display,
                          lead.source_display,
                          lead.assigned_to_name || 'Unassigned',
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </p>
                      <span className="text-caption text-nav-area-marketing inline-flex shrink-0 items-center gap-1 font-semibold">
                        View lead
                        <ArrowUpRight className="size-4" aria-hidden="true" />
                      </span>
                    </div>
                    <p className="text-caption text-text-muted mt-2 line-clamp-2 break-words">
                      {lead.next_action ? `Next: ${lead.next_action}` : 'No next action recorded'}
                    </p>
                  </>
                )
                return (
                  <li key={lead.id}>
                    {canView ? (
                      <Link
                        to="/marketing/leads-detail"
                        search={{
                          id: String(lead.id),
                          returnTo: createLeadReturnContext('/marketing/lead-journal', {
                            ...search,
                            selectedId: '',
                          }),
                        }}
                        className="rounded-control border-border-subtle bg-surface shadow-elevation-sm hover:border-nav-area-marketing/50 hover:bg-nav-area-marketing-soft/25 focus-visible:shadow-focus-ring block min-w-0 border p-4 transition-colors focus-visible:outline-none"
                      >
                        {card}
                      </Link>
                    ) : (
                      <article className="rounded-control border-border-subtle bg-surface shadow-elevation-sm min-w-0 border p-4">
                        {card}
                      </article>
                    )}
                  </li>
                )
              })}
            </ul>
          ) : (
            <EmptyState
              title={count === 0 ? 'No leads match these filters' : 'No leads on this page'}
              description={
                count === 0
                  ? 'Try changing or clearing the filters.'
                  : 'Move to another page to review more records.'
              }
              action={
                canCreate ? (
                  <Link
                    to="/marketing/new-lead"
                    className="rounded-control focus-visible:shadow-focus-ring bg-primary text-label text-text-on-primary hover:bg-primary-hover inline-flex min-h-11 items-center justify-center px-4 py-2 font-semibold transition-colors focus-visible:outline-none"
                  >
                    Register a lead
                  </Link>
                ) : undefined
              }
            />
          )}
          <div className="border-border-subtle flex flex-wrap items-center justify-between gap-2 border-t pt-3">
            <span className="text-caption text-text-secondary">
              Page {Math.min(search.page, pageCount)} of {pageCount}
            </span>
            <div className="flex gap-2">
              <Button
                size="sm"
                variant="outline"
                disabled={search.page <= 1}
                onClick={() => updateSearch({ page: search.page - 1 })}
              >
                Previous
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={search.page >= pageCount}
                onClick={() => updateSearch({ page: search.page + 1 })}
              >
                Next
              </Button>
            </div>
          </div>
        </Card>
        {listQuery.isError && rows.length ? (
          <p className="text-caption text-text-muted" role="status">
            Showing saved results. The latest refresh failed; try again when the connection is
            available.
          </p>
        ) : null}
      </div>
    </PageLayout>
  )
}
