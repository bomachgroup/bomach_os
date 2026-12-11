import { Children, useState, type ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { Building2, Mail, MapPin, Phone, Search, Users } from 'lucide-react'

import { authSessionQueryOptions, hasPermission } from '@/shared/auth/session'
import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'
import { Dialog } from '@/shared/ui/dialog'
import { DropdownSelect } from '@/shared/ui/dropdown-select'
import { EmptyState, SectionErrorState, Skeleton } from '@/shared/ui/feedback-states'
import { FormControl, TextInput } from '@/shared/ui/form-control'
import { PageLayout } from '@/shared/ui/page-layout'
import { StatusChip, type StatusTone } from '@/shared/ui/status-chip'
import type { TeamDirectoryMember } from '../features/team-directory/team-directory.api'
import { teamDirectoryQueries } from '../features/team-directory/team-directory.queries'
import type { MarketingTeamSearch } from '../features/team-directory/team-directory.search'

const PAGE_SIZE = 25

function initials(name: string) {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase())
      .join('') || 'TM'
  )
}

function statusTone(status: string): StatusTone {
  if (status === 'active') return 'success'
  if (status === 'on-leave' || status === 'on-probation') return 'warning'
  return 'neutral'
}

function RetryError({
  title,
  message,
  onRetry,
  compact = false,
}: {
  title: string
  message: string
  onRetry: () => void
  compact?: boolean
}) {
  return (
    <SectionErrorState
      title={title}
      description={message}
      onRetry={onRetry}
      className={compact ? 'py-2' : undefined}
    />
  )
}

function MarketingStatusChip({ tone, children }: { tone: StatusTone; children: ReactNode }) {
  return <StatusChip tone={tone} label={Children.toArray(children).join('')} />
}

function DetailRow({ label, value }: { label: string; value: string | null | undefined }) {
  return (
    <div className="border-border-subtle grid min-w-0 grid-cols-[7rem_minmax(0,1fr)] gap-3 border-b py-2 last:border-b-0">
      <dt className="text-body-sm text-text-muted">{label}</dt>
      <dd className="text-body-sm text-text-primary min-w-0 font-medium break-words">
        {value || 'Not recorded'}
      </dd>
    </div>
  )
}

function MemberCard({ member, onOpen }: { member: TeamDirectoryMember; onOpen: () => void }) {
  return (
    <article className="rounded-surface border-border-subtle bg-surface shadow-elevation-sm flex min-w-0 flex-col gap-3 border p-4">
      <div className="flex min-w-0 items-start gap-3">
        <span className="bg-primary-subtle text-primary text-body-sm flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-full font-semibold">
          {member.profile_picture ? (
            <img className="size-full object-cover" src={member.profile_picture} alt="" />
          ) : (
            initials(member.full_name)
          )}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 items-start justify-between gap-2">
            <h3 className="text-body-md text-text-primary min-w-0 font-semibold break-words">
              {member.full_name}
            </h3>
            <MarketingStatusChip tone={statusTone(member.employment_status)}>
              {member.employment_status.replaceAll('-', ' ')}
            </MarketingStatusChip>
          </div>
          <p className="text-body-sm text-text-secondary mt-1 break-words">
            {member.designation || member.role_name || 'Team member'}
          </p>
        </div>
      </div>
      <div className="border-border-subtle flex min-w-0 flex-wrap items-center justify-between gap-3 border-t pt-3">
        <p className="text-caption text-text-muted flex min-w-0 items-center gap-1.5">
          <Building2 className="size-3.5 shrink-0" aria-hidden="true" />
          <span className="min-w-0 break-words">
            {[member.department_name, member.branch_name].filter(Boolean).join(' · ') ||
              'No department or branch recorded'}
          </span>
        </p>
        <Button
          variant="outline"
          size="sm"
          className="ml-auto shrink-0"
          onClick={onOpen}
          aria-label={`View ${member.full_name}`}
        >
          View
        </Button>
      </div>
    </article>
  )
}

export function MarketingTeamDirectoryPage() {
  const search = useSearch({ from: '/_protected/marketing/team' }) as MarketingTeamSearch
  const navigate = useNavigate()
  const sessionQuery = useQuery(authSessionQueryOptions())
  const session = sessionQuery.data
  const userId = session?.user.id ?? 0
  const employeeId = session?.employee.employee_id ?? ''
  const canList = Boolean(session && hasPermission(session.permissions, 'employees', 'list'))
  const [selectedMember, setSelectedMember] = useState<TeamDirectoryMember | null>(null)
  const [searchDraftState, setSearchDraftState] = useState({
    routeQuery: search.q,
    value: search.q,
  })
  const searchDraft = searchDraftState.routeQuery === search.q ? searchDraftState.value : search.q
  const params = {
    search: search.q,
    departmentId: search.department,
    status: search.status,
    limit: PAGE_SIZE,
    offset: (search.page - 1) * PAGE_SIZE,
  } as const
  const query = useQuery({
    ...teamDirectoryQueries.list(userId, employeeId, params),
    enabled: canList,
  })
  const members = query.data?.items ?? []
  const total = query.data?.total ?? 0
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE))
  const departmentOptions = [
    { value: '', label: 'All departments' },
    ...(query.data?.departments ?? []).map((department) => ({
      value: String(department.id),
      label: department.name,
    })),
  ]

  function updateSearch(partial: Partial<MarketingTeamSearch>) {
    void navigate({
      to: '/marketing/team',
      search: (previous: MarketingTeamSearch) => ({ ...previous, ...partial }),
    })
  }

  if (!sessionQuery.isPending && !canList) {
    return (
      <PageLayout
        title="Team directory"
        leading={<Users className="text-nav-area-marketing size-5" aria-hidden="true" />}
      >
        <Card>
          <EmptyState
            title="Team directory access required"
            description="Your account does not have permission to view the scoped team directory."
          />
        </Card>
      </PageLayout>
    )
  }

  return (
    <PageLayout
      title="Team directory"
      actionsInline
      leading={<Users className="text-nav-area-marketing size-5" aria-hidden="true" />}
    >
      <div className="space-y-5">
        <Card className="space-y-4">
          <div className="tablet:grid-cols-[minmax(15rem,1.6fr)_minmax(12rem,1fr)_minmax(11rem,.8fr)] grid min-w-0 gap-3">
            <FormControl id="team-search" label="Search team">
              <div className="relative">
                <Search
                  className="text-text-muted pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2"
                  aria-hidden="true"
                />
                <TextInput
                  className="pl-9"
                  value={searchDraft}
                  onChange={(event) => {
                    const value = event.target.value
                    setSearchDraftState({ routeQuery: search.q, value })
                    if (!value) updateSearch({ q: '', page: 1 })
                  }}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') updateSearch({ q: searchDraft.trim(), page: 1 })
                  }}
                  placeholder="Name, role, email, or staff ID"
                />
              </div>
            </FormControl>
            <FormControl id="team-department" label="Department">
              <DropdownSelect
                value={search.department}
                options={departmentOptions}
                onChange={(value) => updateSearch({ department: value, page: 1 })}
                aria-label="Filter by department"
              />
            </FormControl>
            <FormControl id="team-status" label="Employment status">
              <DropdownSelect
                value={search.status}
                options={[
                  { value: 'all', label: 'All employees' },
                  { value: 'active', label: 'Active only' },
                  { value: 'inactive', label: 'Inactive only' },
                ]}
                onChange={(value) =>
                  updateSearch({ status: value as MarketingTeamSearch['status'], page: 1 })
                }
                aria-label="Filter by employment status"
              />
            </FormControl>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <MarketingStatusChip tone="info">
              {total} matching {total === 1 ? 'member' : 'members'}
            </MarketingStatusChip>
            {search.q || search.department || search.status !== 'all' ? (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setSearchDraftState({ routeQuery: '', value: '' })
                  updateSearch({ q: '', department: '', status: 'all', page: 1 })
                }}
              >
                Clear filters
              </Button>
            ) : null}
            <Button
              variant="outline"
              size="sm"
              onClick={() => updateSearch({ q: searchDraft.trim(), page: 1 })}
              leadingIcon={<Search className="size-4" aria-hidden="true" />}
            >
              Search
            </Button>
          </div>
        </Card>

        {query.isError && !query.data ? (
          <RetryError
            title="Team directory could not load"
            message={query.error.message}
            onRetry={() => void query.refetch()}
          />
        ) : null}
        {query.isError && query.data ? (
          <RetryError
            compact
            title="Directory refresh failed"
            message="Showing the last loaded team data."
            onRetry={() => void query.refetch()}
          />
        ) : null}
        {query.isPending ? (
          <div className="tablet:grid-cols-2 desktop:grid-cols-3 grid gap-3">
            {Array.from({ length: 6 }, (_, index) => (
              <Skeleton key={index} className="h-24" />
            ))}
          </div>
        ) : members.length === 0 ? (
          <Card>
            <EmptyState
              title={
                search.q || search.department || search.status !== 'all'
                  ? 'No team members match these filters'
                  : 'No team members found'
              }
              description="Try clearing a filter or check the employee records available to your role."
            />
          </Card>
        ) : (
          <div className="space-y-4">
            <div className="tablet:grid-cols-2 desktop:grid-cols-3 grid gap-3">
              {members.map((member) => (
                <MemberCard
                  key={member.id}
                  member={member}
                  onOpen={() => setSelectedMember(member)}
                />
              ))}
            </div>
            {pageCount > 1 ? (
              <div className="flex items-center justify-between gap-3">
                <p className="text-body-sm text-text-secondary">
                  Page {search.page} of {pageCount}
                </p>
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={search.page <= 1}
                    onClick={() => updateSearch({ page: search.page - 1 })}
                  >
                    Previous
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={search.page >= pageCount}
                    onClick={() => updateSearch({ page: search.page + 1 })}
                  >
                    Next
                  </Button>
                </div>
              </div>
            ) : null}
          </div>
        )}
      </div>

      <Dialog
        open={Boolean(selectedMember)}
        onOpenChange={(open) => {
          if (!open) setSelectedMember(null)
        }}
        title={selectedMember?.full_name ?? 'Team member'}
        description="Employee details available within your branch and department scope."
        size="md"
        fitContent
        compactOnMobile
      >
        {selectedMember ? (
          <div className="space-y-4">
            <div className="rounded-control bg-surface-muted flex min-w-0 items-center gap-3 p-3">
              <span className="bg-primary-subtle text-primary text-body-md flex size-12 shrink-0 items-center justify-center rounded-full font-semibold">
                {initials(selectedMember.full_name)}
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-body-md text-text-primary truncate font-semibold">
                  {selectedMember.designation || selectedMember.role_name || 'Team member'}
                </p>
                <p className="text-caption text-text-muted mt-1">{selectedMember.employee_id}</p>
              </div>
              <MarketingStatusChip tone={statusTone(selectedMember.employment_status)}>
                {selectedMember.employment_status}
              </MarketingStatusChip>
            </div>
            <dl className="divide-border-subtle divide-y">
              <DetailRow label="Department" value={selectedMember.department_name} />
              <DetailRow label="Branch" value={selectedMember.branch_name} />
              <DetailRow label="Role" value={selectedMember.role_name} />
              <DetailRow label="Work type" value={selectedMember.employment_type} />
              <DetailRow label="Location" value={selectedMember.location} />
            </dl>
            <div className="flex flex-wrap gap-2">
              {selectedMember.email ? (
                <a
                  className="rounded-control border-border-subtle text-primary text-body-sm inline-flex min-h-10 min-w-0 items-center gap-2 border px-3 font-medium break-all"
                  href={`mailto:${selectedMember.email}`}
                >
                  <Mail className="size-4 shrink-0" aria-hidden="true" />
                  {selectedMember.email}
                </a>
              ) : null}
              {selectedMember.phone_number ? (
                <a
                  className="rounded-control border-border-subtle text-primary text-body-sm inline-flex min-h-10 items-center gap-2 border px-3 font-medium"
                  href={`tel:${selectedMember.phone_number}`}
                >
                  <Phone className="size-4" aria-hidden="true" />
                  {selectedMember.phone_number}
                </a>
              ) : null}
              {selectedMember.location ? (
                <span className="text-caption text-text-muted inline-flex min-h-10 items-center gap-2 px-2">
                  <MapPin className="size-4" aria-hidden="true" />
                  {selectedMember.location}
                </span>
              ) : null}
            </div>
          </div>
        ) : null}
      </Dialog>
    </PageLayout>
  )
}
