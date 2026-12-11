import { useEffect, useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { ArrowUpRight, Check, ClipboardCheck, Settings2 } from 'lucide-react'

import { authSessionQueryOptions } from '@/shared/auth/session'
import { presentError } from '@/shared/errors'
import { Alert } from '@/shared/ui/alert'
import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'
import { Dialog } from '@/shared/ui/dialog'
import { DropdownSelect, type DropdownSelectOption } from '@/shared/ui/dropdown-select'
import { EmptyState, ErrorState, Skeleton } from '@/shared/ui/feedback-states'
import { FormControl, TextArea, TextInput } from '@/shared/ui/form-control'
import { FormSection } from '@/shared/ui/form-section'
import { PageLayout } from '@/shared/ui/page-layout'
import { ResponsivePageActionLabel } from '@/shared/ui/page-header'
import { StatusChip, type StatusTone } from '@/shared/ui/status-chip'
import {
  marketingApprovalsApi,
  type MarketingApprovalItem,
  type MarketingReviewType,
} from '../features/approvals/approvals.api'
import {
  marketingApprovalsKeys,
  marketingApprovalsQueries,
} from '../features/approvals/approvals.queries'
import type { MarketingApprovalsSearch } from '../features/approvals/approvals.search'

const typeLabels: Record<MarketingReviewType, string> = {
  campaign_request: 'Campaign request',
  content_asset: 'Content review',
  partner_report: 'Partner work report',
  partner_commission: 'Commission verification',
}

const reviewTypeOptions: DropdownSelectOption[] = [
  { value: 'campaign_request', label: typeLabels.campaign_request },
  { value: 'content_asset', label: typeLabels.content_asset },
  { value: 'partner_report', label: typeLabels.partner_report },
  { value: 'partner_commission', label: typeLabels.partner_commission },
]

const statusOptions: DropdownSelectOption[] = [
  { value: 'pending', label: 'Pending' },
  { value: 'unassigned', label: 'Unassigned' },
  { value: 'changes_requested', label: 'Changes requested' },
  { value: 'approved', label: 'Approved' },
  { value: 'rejected', label: 'Rejected' },
  { value: 'all', label: 'All statuses' },
]

function tone(status: string): StatusTone {
  if (status === 'approved') return 'success'
  if (status === 'rejected') return 'danger'
  if (status === 'unassigned' || status === 'changes_requested') return 'warning'
  return 'info'
}

function canRouteReview(item: MarketingApprovalItem) {
  return (
    item.can_route && ['pending', 'unassigned', 'changes_requested'].includes(item.review_status)
  )
}

function dateText(value: string | null) {
  if (!value) return 'Date unavailable'
  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat('en-NG', { dateStyle: 'medium', timeStyle: 'short' }).format(date)
}

function reviewerInitials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join('')
}

function ReviewerOptionCard({
  person,
  checked,
  onChange,
}: {
  person: {
    user_id: number
    name: string
    email: string
    role_name: string
    branch_name: string
  }
  checked: boolean
  onChange: (checked: boolean) => void
}) {
  const initials = reviewerInitials(person.name) || '?'
  return (
    <label
      className={`rounded-control phone:gap-3 phone:p-3 flex min-w-0 cursor-pointer items-start gap-2 border p-2 transition-colors ${checked ? 'border-primary/40 bg-primary-subtle/35' : 'border-border-subtle bg-surface hover:bg-surface-muted/50'}`}
    >
      <input
        type="checkbox"
        aria-label={`Select ${person.name}`}
        className="accent-primary phone:size-5 mt-1 size-4 shrink-0"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
      />
      <span
        aria-hidden="true"
        className="bg-primary-subtle text-primary text-caption phone:size-10 flex size-8 shrink-0 items-center justify-center rounded-full font-semibold"
      >
        {initials}
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-1">
          <span className="text-body-sm text-text-primary min-w-0 font-semibold break-words">
            {person.name}
          </span>
          {checked ? <StatusChip label="Selected" tone="primary" dense /> : null}
        </span>
        <span
          className="text-caption text-text-secondary phone:line-clamp-none mt-1 line-clamp-2 block min-w-0 break-all"
          title={person.email}
        >
          {person.email}
        </span>
        <span
          className="text-overline text-text-muted phone:flex phone:flex-wrap phone:items-center phone:gap-x-2 phone:gap-y-1 phone:line-clamp-none mt-2 line-clamp-2 block min-w-0"
          title={`${person.role_name} · ${person.branch_name || 'Company-wide'}`}
        >
          <span>{person.role_name}</span>
          <span aria-hidden="true"> · </span>
          <span>{person.branch_name || 'Company-wide'}</span>
        </span>
      </span>
    </label>
  )
}

function RoutingDialog({
  branches,
  onClose,
}: {
  branches: Array<{ id: number; name: string }>
  onClose: () => void
}) {
  const client = useQueryClient()
  const [type, setType] = useState<MarketingReviewType>('campaign_request')
  const [branch, setBranch] = useState('company')
  const [reviewerDrafts, setReviewerDrafts] = useState<Record<string, number[]>>({})
  const [error, setError] = useState('')
  const branchId = branch === 'company' ? null : Number(branch)
  const ruleKey = `${type}:${branchId ?? 'company'}`
  const rules = useQuery({
    queryKey: ['marketing', 'approvals', 'routing-rules'],
    queryFn: ({ signal }) => marketingApprovalsApi.routing(signal),
  })
  const options = useQuery({
    queryKey: ['marketing', 'approvals', 'routing-options', type, branchId],
    queryFn: ({ signal }) => marketingApprovalsApi.routingOptions(type, branchId, signal),
  })
  const savedReviewers =
    rules.data?.items.find((item) => item.review_type === type && item.branch_id === branchId)
      ?.reviewer_ids ?? []
  const selected = reviewerDrafts[ruleKey] ?? savedReviewers
  function updateSelected(updater: (current: number[]) => number[]) {
    setReviewerDrafts((current) => ({
      ...current,
      [ruleKey]: updater(current[ruleKey] ?? savedReviewers),
    }))
  }
  const save = useMutation({
    mutationFn: () => marketingApprovalsApi.saveRule(type, branchId, selected),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: marketingApprovalsKeys.all })
      onClose()
    },
    onError: (cause) => setError(presentError(cause, 'form-submit').message),
  })
  const canSave = Boolean(
    rules.data && options.data && !rules.isError && !options.isError && !save.isPending,
  )
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !save.isPending) onClose()
      }}
      title="Reviewer routing"
      description="Choose the default reviewers for each review type and branch."
      size="lg"
      fitContent
      dismissDisabled={save.isPending}
      footer={
        <>
          <Button variant="outline" disabled={save.isPending} onClick={onClose}>
            Cancel
          </Button>
          <Button disabled={!canSave} isLoading={save.isPending} onClick={() => save.mutate()}>
            Save routing rule
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {error ? (
          <Alert tone="danger" role="alert" title="Routing was not saved">
            {error}
          </Alert>
        ) : null}
        {rules.isError ? (
          <Alert tone="danger" title="Saved reviewer rules could not load">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span>{presentError(rules.error, 'page-load').message}</span>
              <Button variant="outline" size="sm" onClick={() => void rules.refetch()}>
                Try again
              </Button>
            </div>
          </Alert>
        ) : null}
        <FormSection className="space-y-4">
          <div>
            <h3 className="text-h3 text-text-primary font-semibold">Rule scope</h3>
            <p className="text-caption text-text-secondary mt-1">
              Choose the review type and branch that share this default reviewer group.
            </p>
          </div>
          <div className="phone:grid-cols-2 grid min-w-0 gap-4">
            <FormControl id="routing-type" label="Review type">
              <DropdownSelect
                value={type}
                options={reviewTypeOptions}
                onChange={(value) => {
                  setError('')
                  setType(value as MarketingReviewType)
                }}
              />
            </FormControl>
            <FormControl id="routing-branch" label="Owning branch">
              <DropdownSelect
                value={branch}
                options={[
                  { value: 'company', label: 'Company default' },
                  ...branches.map((item) => ({ value: String(item.id), label: item.name })),
                ]}
                onChange={(value) => {
                  setError('')
                  setBranch(value)
                }}
              />
            </FormControl>
          </div>
        </FormSection>
        <FormSection className="space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h3 className="text-h3 text-text-primary font-semibold">Default reviewers</h3>
              <p className="text-caption text-text-secondary mt-1">
                Select eligible reviewers for this type and branch.
              </p>
            </div>
            {options.data ? (
              <StatusChip
                label={`${selected.length} selected`}
                tone={selected.length ? 'primary' : 'neutral'}
              />
            ) : null}
          </div>
          {options.isLoading || (rules.isLoading && !rules.isError) ? (
            <Skeleton className="h-28" />
          ) : null}
          {options.isError ? (
            <Alert tone="danger" title="Reviewer choices could not load">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span>{presentError(options.error, 'page-load').message}</span>
                <Button variant="outline" size="sm" onClick={() => void options.refetch()}>
                  Try again
                </Button>
              </div>
            </Alert>
          ) : null}
          {options.data ? (
            <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
              {options.data.reviewers.map((person) => (
                <ReviewerOptionCard
                  key={person.user_id}
                  person={person}
                  checked={selected.includes(person.user_id)}
                  onChange={(checked) =>
                    updateSelected((current) =>
                      checked
                        ? [...new Set([...current, person.user_id])]
                        : current.filter((id) => id !== person.user_id),
                    )
                  }
                />
              ))}
              {options.data.reviewers.length === 0 ? (
                <EmptyState
                  title="No eligible reviewers"
                  description="Reviews in this scope will remain unassigned until an eligible reviewer is available."
                />
              ) : null}
            </div>
          ) : null}
          <p className="text-caption text-text-secondary border-border-subtle border-t pt-3">
            Existing reviews keep their current assignments when default routing changes. Manage
            individual assignments from the review card.
          </p>
        </FormSection>
      </div>
    </Dialog>
  )
}

function ReviewCard({
  item,
  canReview,
  decisionPending,
  decisionFeedback,
  onDecision,
  onRoute,
}: {
  item: MarketingApprovalItem
  canReview: boolean
  decisionPending: boolean
  decisionFeedback?: { tone: 'success' | 'danger'; message: string }
  onDecision: (
    item: MarketingApprovalItem,
    action: 'approve' | 'reject' | 'request_changes',
    note: string,
  ) => void
  onRoute: (item: MarketingApprovalItem) => void
}) {
  const [decision, setDecision] = useState<'reject' | 'request_changes' | null>(null)
  const [note, setNote] = useState('')
  const activeReviewers = item.assigned_reviewers.filter(
    (reviewer) => reviewer.round === item.current_round,
  )
  const details = Object.entries(item.context).filter(
    ([, value]) => value !== null && value !== '' && value !== undefined,
  )
  return (
    <Card className="tablet:p-5 space-y-4 p-4">
      <div className="flex min-w-0 items-start justify-between gap-3">
        <div className="min-w-0 flex-1 space-y-1">
          <h2 className="text-h3 text-text-primary min-w-0 font-semibold break-words">
            {item.title}
          </h2>
          <p className="text-body-sm text-text-secondary">
            {typeLabels[item.source_type]} · {item.branch_name}
          </p>
          <p className="text-body-sm text-text-muted">
            Submitted by {item.submitted_by_name} · {dateText(item.submitted_at)}
          </p>
        </div>
        <StatusChip
          className="mt-0.5 shrink-0"
          label={item.review_status.replaceAll('_', ' ')}
          tone={tone(item.review_status)}
        />
      </div>
      {decisionFeedback ? (
        <Alert
          tone={decisionFeedback.tone}
          role={decisionFeedback.tone === 'danger' ? 'alert' : 'status'}
          title={decisionFeedback.tone === 'danger' ? 'Review action failed' : 'Review updated'}
        >
          {decisionFeedback.message}
        </Alert>
      ) : null}
      {item.description ? (
        <p className="text-body-sm text-text-secondary whitespace-pre-wrap">{item.description}</p>
      ) : null}
      {details.length ? (
        <dl className="rounded-control border-border-subtle bg-surface-muted/55 text-body-sm phone:grid-cols-2 tablet:grid-cols-3 grid min-w-0 gap-3 border p-3.5">
          {details.map(([key, value]) => (
            <div key={key} className="min-w-0">
              <dt className="text-text-muted capitalize">{key.replaceAll('_', ' ')}</dt>
              <dd className="font-medium break-words">{String(value)}</dd>
            </div>
          ))}
        </dl>
      ) : null}
      <section className="rounded-control border-border-subtle bg-surface-muted/35 space-y-2 border p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-label font-semibold">Review team · Round {item.current_round}</p>
          <span className="text-caption text-text-muted">{activeReviewers.length} assigned</span>
        </div>
        {activeReviewers.length ? (
          <div className="flex min-w-0 flex-wrap gap-2">
            {activeReviewers.map((reviewer) => (
              <StatusChip
                key={reviewer.id}
                label={`${reviewer.reviewer_name}${reviewer.is_current_user ? ' (you)' : ''}`}
                tone={reviewer.is_current_user ? 'primary' : 'neutral'}
              />
            ))}
          </div>
        ) : (
          <p className="text-body-sm text-warning-foreground rounded-control border-warning/20 bg-warning-subtle/45 border p-3">
            No reviewer is assigned. A routing manager can assign an eligible reviewer.
          </p>
        )}
      </section>
      {canReview && item.assigned_to_me && item.review_status === 'pending' ? (
        <div className="rounded-control border-border-subtle bg-surface-muted space-y-3 border p-3">
          {decision ? (
            <FormControl
              id={`review-note-${item.review_id}`}
              label={decision === 'reject' ? 'Rejection reason' : 'Requested changes'}
              required
            >
              <TextArea
                rows={3}
                value={note}
                onChange={(event) => setNote(event.target.value)}
                placeholder="Provide a clear, actionable note."
              />
            </FormControl>
          ) : (
            <p className="text-body-sm text-text-secondary">
              You are assigned to this review. The first reviewer to decide completes this round.
            </p>
          )}
          <div className="flex flex-wrap justify-end gap-2">
            {decision ? (
              <>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={decisionPending}
                  onClick={() => {
                    setDecision(null)
                    setNote('')
                  }}
                >
                  Cancel
                </Button>
                <Button
                  size="sm"
                  variant={decision === 'reject' ? 'danger' : 'primary'}
                  disabled={!note.trim() || decisionPending}
                  isLoading={decisionPending}
                  onClick={() => onDecision(item, decision, note.trim())}
                >
                  {decision === 'reject' ? 'Reject item' : 'Request changes'}
                </Button>
              </>
            ) : (
              <>
                {item.source_type !== 'partner_commission' ? (
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={decisionPending}
                    onClick={() => setDecision('request_changes')}
                  >
                    Request changes
                  </Button>
                ) : null}
                <Button
                  size="sm"
                  variant="outline"
                  disabled={decisionPending}
                  onClick={() => setDecision('reject')}
                >
                  Reject
                </Button>
                <Button
                  size="sm"
                  disabled={decisionPending}
                  isLoading={decisionPending}
                  leadingIcon={<Check className="size-4" />}
                  onClick={() => onDecision(item, 'approve', '')}
                >
                  Approve
                </Button>
              </>
            )}
          </div>
        </div>
      ) : null}
      {item.events.length ? (
        <details className="text-body-sm text-text-secondary">
          <summary className="cursor-pointer font-semibold">
            Review history ({item.events.length})
          </summary>
          <ol className="border-border-subtle mt-3 space-y-2 border-l pl-4">
            {[...item.events].reverse().map((event) => (
              <li key={event.id}>
                <span className="font-semibold">{event.event_type.replaceAll('_', ' ')}</span> ·{' '}
                {event.actor_name} · {dateText(event.created_at)}
              </li>
            ))}
          </ol>
        </details>
      ) : null}
      <div className="border-border-subtle flex flex-wrap justify-end gap-2 border-t pt-3">
        {canRouteReview(item) ? (
          <Button
            size="sm"
            variant="outline"
            leadingIcon={<Settings2 className="size-4" aria-hidden="true" />}
            onClick={() => onRoute(item)}
          >
            Manage reviewers
          </Button>
        ) : null}
        <a
          className="rounded-control border-border-strong bg-surface text-text-primary focus-visible:shadow-focus-ring text-caption hover:bg-surface-muted inline-flex min-h-9 items-center justify-center gap-2 border px-3 font-semibold whitespace-nowrap transition-colors focus-visible:outline-none"
          href={item.source_link}
        >
          Open source
          <ArrowUpRight className="size-4" aria-hidden="true" />
        </a>
      </div>
    </Card>
  )
}

export function MarketingApprovalsPage() {
  const search = useSearch({ from: '/_protected/marketing/approvals' }) as MarketingApprovalsSearch
  const navigate = useNavigate({ from: '/marketing/approvals' })
  const session = useQuery(authSessionQueryOptions())
  const client = useQueryClient()
  const userId = session.data?.user.id ?? 0
  const filters = {
    queue: search.queue,
    status: search.status,
    type: search.type,
    branchId: search.branchId,
    search: search.search,
  }
  const query = useQuery({
    ...marketingApprovalsQueries.list(userId, filters),
    enabled: userId > 0,
  })
  const focusedReviewId = useRef<number | null>(null)
  useEffect(() => {
    const targetId = search.reviewId
    if (!targetId || !query.data?.items.some((item) => item.review_id === targetId)) return
    if (focusedReviewId.current === targetId) return
    focusedReviewId.current = targetId
    const target = document.getElementById(`marketing-review-${targetId}`)
    target?.scrollIntoView?.({ block: 'center', behavior: 'smooth' })
    target?.focus({ preventScroll: true })
  }, [query.data, search.reviewId])
  const [routingOpen, setRoutingOpen] = useState(false)
  const [routeItem, setRouteItem] = useState<MarketingApprovalItem | null>(null)
  const [routeIds, setRouteIds] = useState<number[]>([])
  const [routeError, setRouteError] = useState('')
  const [decisionFeedback, setDecisionFeedback] = useState<
    Record<number, { tone: 'success' | 'danger'; message: string }>
  >({})
  const canReview = Boolean(session.data?.permissions.marketing_approvals?.includes('review'))
  const routeOptions = useQuery({
    queryKey: [
      'marketing',
      'approvals',
      'item-options',
      routeItem?.source_type,
      routeItem?.branch_id,
    ],
    queryFn: ({ signal }) =>
      marketingApprovalsApi.routingOptions(routeItem!.source_type, routeItem!.branch_id, signal),
    enabled: Boolean(routeItem),
  })
  const decide = useMutation({
    mutationFn: ({
      item,
      action,
      note,
    }: {
      item: MarketingApprovalItem
      action: 'approve' | 'reject' | 'request_changes'
      note: string
    }) => marketingApprovalsApi.decide(item.source_type, item.source_id, action, note),
    onSuccess: async (_, variables) => {
      setDecisionFeedback((current) => ({
        ...current,
        [variables.item.review_id]: {
          tone: 'success',
          message: `${variables.item.title} was updated.`,
        },
      }))
      await client.invalidateQueries({ queryKey: marketingApprovalsKeys.all })
    },
    onError: (cause, variables) =>
      setDecisionFeedback((current) => ({
        ...current,
        [variables.item.review_id]: {
          tone: 'danger',
          message: presentError(cause, 'form-submit').message,
        },
      })),
  })
  const route = useMutation({
    mutationFn: () =>
      marketingApprovalsApi.route(routeItem!.source_type, routeItem!.source_id, routeIds),
    onSuccess: async () => {
      setRouteItem(null)
      await client.invalidateQueries({ queryKey: marketingApprovalsKeys.all })
    },
    onError: (cause) => setRouteError(presentError(cause, 'form-submit').message),
  })
  function updateSearch(partial: Partial<MarketingApprovalsSearch>) {
    void navigate({ search: (previous: MarketingApprovalsSearch) => ({ ...previous, ...partial }) })
  }
  function openRoute(item: MarketingApprovalItem) {
    if (!canRouteReview(item)) return
    route.reset()
    setRouteError('')
    setRouteItem(item)
    setRouteIds(
      item.assigned_reviewers
        .filter((reviewer) => reviewer.round === item.current_round && reviewer.reviewer_id)
        .map((reviewer) => reviewer.reviewer_id!),
    )
  }
  const itemToRoute =
    routeItem && query.data?.items.find((item) => item.review_id === routeItem.review_id)
  const canSaveRoute = Boolean(
    itemToRoute &&
    canRouteReview(itemToRoute) &&
    routeOptions.data &&
    !routeOptions.isError &&
    !route.isPending,
  )
  return (
    <PageLayout
      title="Approval center"
      subtitle="One permission-aware queue for Marketing decisions"
      leading={<ClipboardCheck className="size-[18px]" />}
      actionsInline
      actions={
        query.data?.can_manage_routing ? (
          <Button
            aria-label="Routing rules"
            variant="outline"
            size="sm"
            leadingIcon={<Settings2 className="size-4" />}
            onClick={() => setRoutingOpen(true)}
          >
            <ResponsivePageActionLabel full="Routing rules" compact="Routing" />
          </Button>
        ) : null
      }
    >
      <div className="space-y-5">
        <Card className="space-y-4">
          <div
            className="bg-surface-muted rounded-control grid grid-cols-3 gap-1 p-1"
            role="tablist"
            aria-label="Approval queue"
          >
            {[
              ['mine', 'My assigned reviews', 'My reviews'],
              ['unassigned', 'Unassigned', 'Unassigned'],
              ['all', 'All reviews', 'All reviews'],
            ].map(([value, label]) => (
              <button
                key={value}
                type="button"
                role="tab"
                aria-label={label}
                aria-selected={search.queue === value}
                className={`rounded-control text-caption phone:text-body-sm min-h-10 min-w-0 px-2 text-center leading-tight font-semibold transition-colors ${search.queue === value ? 'bg-surface text-primary shadow-elevation-sm' : 'text-text-secondary hover:bg-surface/70'}`}
                onClick={() => updateSearch({ queue: value as MarketingApprovalsSearch['queue'] })}
              >
                {label === 'My assigned reviews' ? (
                  <>
                    <span className="phone:hidden">My reviews</span>
                    <span className="phone:inline hidden">My assigned reviews</span>
                  </>
                ) : (
                  label
                )}
              </button>
            ))}
          </div>
          <div className="tablet:grid-cols-[minmax(0,1fr)_13rem_14rem] grid gap-3">
            <FormControl id="approval-search" label="Search reviews">
              <TextInput
                value={search.search}
                onChange={(event) => updateSearch({ search: event.target.value })}
                placeholder="Title, submitter, or branch"
              />
            </FormControl>
            <FormControl id="approval-status" label="Status">
              <DropdownSelect
                value={search.status}
                options={statusOptions}
                onChange={(value) =>
                  updateSearch({ status: value as MarketingApprovalsSearch['status'] })
                }
              />
            </FormControl>
            <FormControl id="approval-type" label="Review type">
              <DropdownSelect
                value={search.type}
                options={[{ value: 'all', label: 'All review types' }, ...reviewTypeOptions]}
                onChange={(value) => updateSearch({ type: value })}
              />
            </FormControl>
          </div>
          {query.data?.branches.length ? (
            <FormControl id="approval-branch" label="Owning branch">
              <DropdownSelect
                className="tablet:max-w-sm"
                value={search.branchId}
                options={[
                  { value: 'all', label: 'All accessible branches' },
                  ...query.data.branches.map((branch) => ({
                    value: String(branch.id),
                    label: branch.name,
                  })),
                ]}
                onChange={(value) => updateSearch({ branchId: value })}
              />
            </FormControl>
          ) : null}
        </Card>
        {search.reviewId &&
        query.isSuccess &&
        !query.data.items.some((item) => item.review_id === search.reviewId) ? (
          <Alert tone="warning" role="status" title="Review not available in this queue">
            The requested review may have been completed, removed from your assignment, or may be
            outside your access scope.
          </Alert>
        ) : null}
        {query.isLoading ? (
          <div className="space-y-3">
            <Skeleton className="h-48" />
            <Skeleton className="h-48" />
          </div>
        ) : query.isError ? (
          <ErrorState
            title="Approvals could not load"
            error={query.error}
            action={
              <Button variant="outline" onClick={() => void query.refetch()}>
                Try again
              </Button>
            }
          />
        ) : query.data?.items.length ? (
          <>
            <div>
              <h2 className="text-h2 font-semibold">
                {search.queue === 'mine'
                  ? 'My assigned reviews'
                  : search.queue === 'unassigned'
                    ? 'Unassigned reviews'
                    : 'Marketing reviews'}
              </h2>
              <p className="text-body-sm text-text-secondary">
                {query.data.count} review{query.data.count === 1 ? '' : 's'} in the selected scope
              </p>
            </div>
            <div className="space-y-3">
              {query.data.items.map((item) => (
                <div
                  key={`${item.source_type}-${item.source_id}`}
                  id={`marketing-review-${item.review_id}`}
                  tabIndex={-1}
                  aria-label={
                    item.review_id === search.reviewId
                      ? `Notification target: ${item.title}`
                      : undefined
                  }
                  className={
                    item.review_id === search.reviewId
                      ? 'ring-primary/35 ring-offset-surface rounded-2xl ring-2 ring-offset-2'
                      : undefined
                  }
                >
                  <ReviewCard
                    item={item}
                    canReview={canReview}
                    decisionPending={
                      decide.isPending && decide.variables?.item.review_id === item.review_id
                    }
                    decisionFeedback={decisionFeedback[item.review_id]}
                    onDecision={(review, action, note) => {
                      setDecisionFeedback((current) => {
                        const next = { ...current }
                        delete next[review.review_id]
                        return next
                      })
                      decide.mutate({ item: review, action, note })
                    }}
                    onRoute={openRoute}
                  />
                </div>
              ))}
            </div>
          </>
        ) : (
          <Card>
            <EmptyState
              icon={<ClipboardCheck className="size-6" />}
              title="No reviews in this queue"
              description={
                search.queue === 'mine'
                  ? 'When a review is assigned to you, it will appear here.'
                  : 'Try another queue or clear filters to find other Marketing reviews.'
              }
              action={
                <Button
                  variant="outline"
                  onClick={() =>
                    updateSearch({
                      queue: 'all',
                      status: 'all',
                      type: 'all',
                      branchId: 'all',
                      search: '',
                      reviewId: undefined,
                    })
                  }
                >
                  Clear filters
                </Button>
              }
            />
          </Card>
        )}
      </div>
      {routingOpen && query.data ? (
        <RoutingDialog branches={query.data.branches} onClose={() => setRoutingOpen(false)} />
      ) : null}
      {itemToRoute ? (
        <Dialog
          open
          onOpenChange={(open) => {
            if (!open && !route.isPending) setRouteItem(null)
          }}
          title="Manage reviewers"
          description={`${itemToRoute.title} · Round ${itemToRoute.current_round}`}
          size="md"
          fitContent
          dismissDisabled={route.isPending}
          footer={
            <>
              <Button variant="outline" onClick={() => setRouteItem(null)}>
                Cancel
              </Button>
              <Button
                disabled={!canSaveRoute}
                isLoading={route.isPending}
                onClick={() => {
                  setRouteError('')
                  route.mutate()
                }}
              >
                Save reviewers
              </Button>
            </>
          }
        >
          <div className="space-y-4">
            {routeError ? (
              <Alert tone="danger" role="alert" title="Reviewers were not saved">
                {routeError}
              </Alert>
            ) : null}
            {routeOptions.isError ? (
              <Alert tone="danger" title="Reviewer choices could not load">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span>{presentError(routeOptions.error, 'page-load').message}</span>
                  <Button variant="outline" size="sm" onClick={() => void routeOptions.refetch()}>
                    Try again
                  </Button>
                </div>
              </Alert>
            ) : null}
            {routeOptions.isLoading ? <Skeleton className="h-28" /> : null}
            {routeOptions.data ? (
              <FormSection className="space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h3 className="text-h3 text-text-primary font-semibold">Review team</h3>
                    <p className="text-caption text-text-secondary mt-1">
                      Choose the reviewers for this round.
                    </p>
                  </div>
                  <StatusChip
                    label={`${routeIds.length} selected`}
                    tone={routeIds.length ? 'primary' : 'neutral'}
                  />
                </div>
                <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
                  {routeOptions.data.reviewers.map((person) => (
                    <ReviewerOptionCard
                      key={person.user_id}
                      person={person}
                      checked={routeIds.includes(person.user_id)}
                      onChange={(checked) => {
                        setRouteError('')
                        setRouteIds((current) =>
                          checked
                            ? [...new Set([...current, person.user_id])]
                            : current.filter((id) => id !== person.user_id),
                        )
                      }}
                    />
                  ))}
                  {routeOptions.data.reviewers.length === 0 ? (
                    <EmptyState
                      title="No eligible reviewers"
                      description="Update role access or choose a branch with reviewers for this type."
                    />
                  ) : null}
                </div>
              </FormSection>
            ) : null}
            <p className="text-body-sm text-text-secondary">
              The first reviewer to decide completes the round; remaining assignments are
              superseded.
            </p>
          </div>
        </Dialog>
      ) : null}
    </PageLayout>
  )
}
