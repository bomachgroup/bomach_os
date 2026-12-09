import { useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useSearch } from '@tanstack/react-router'
import {
  CalendarClock,
  Mail,
  MapPin,
  MessageSquarePlus,
  Phone,
  ShieldAlert,
  UserRound,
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
import { FormControl, TextArea, TextInput } from '@/shared/ui/form-control'
import { FormSection } from '@/shared/ui/form-section'
import { DatePickerField } from '@/shared/ui/date-picker-field'
import { TimePickerField } from '@/shared/ui/time-picker-field'
import { PageLayout } from '@/shared/ui/page-layout'
import { PageBackLinkContent, pageBackLinkClassName } from '@/shared/ui/page-back-link'
import { StatusChip, type StatusTone } from '@/shared/ui/status-chip'
import { marketingOverviewQueryKeys } from '../features/overview/overview.queries'
import {
  LEAD_STAGES,
  marketingPipelineApi,
  type LeadStage,
} from '../features/pipeline/pipeline.api'
import { marketingPipelineQueryKeys } from '../features/pipeline/pipeline.queries'
import {
  resolveLeadReturnContext,
  type LeadDetailSearch,
  type LeadReturnTarget,
} from '../features/leads/lead-navigation'
import {
  LEAD_ACTIVITY_OUTCOMES,
  LEAD_ACTIVITY_TYPES,
  marketingLeadsApi,
  type LeadActivityInput,
  type LeadActivityOutcome,
  type LeadActivityType,
} from '../features/leads/leads.api'
import { marketingLeadsQueryKeys, marketingLeadsQueries } from '../features/leads/leads.queries'

const stageLabels: Record<LeadStage, string> = {
  new: 'New',
  contacted: 'Contacted',
  qualified: 'Qualified',
  proposal_sent: 'Proposal sent',
  negotiation: 'Negotiation',
  won: 'Won',
  lost: 'Lost',
  dormant: 'Dormant',
}

const activityTypes = [...LEAD_ACTIVITY_TYPES]
const activityOutcomes = [...LEAD_ACTIVITY_OUTCOMES]

function money(value: string | number): string {
  const amount = Number(value)
  if (!Number.isFinite(amount)) return 'Not recorded'
  return new Intl.NumberFormat('en-NG', {
    style: 'currency',
    currency: 'NGN',
    maximumFractionDigits: 0,
  }).format(amount)
}

function fullDate(value: string | null): string {
  if (!value) return 'Not recorded'
  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? 'Not recorded'
    : new Intl.DateTimeFormat('en-NG', {
        dateStyle: 'medium',
        timeStyle: 'short',
      }).format(date)
}

function toIsoDateTime(date: string, time: string): string | null {
  if (!date || !time) return null
  const value = new Date(`${date}T${time}`)
  return Number.isNaN(value.getTime()) ? null : value.toISOString()
}

function toneForPriority(priority: string): StatusTone {
  if (priority.toLowerCase() === 'hot') return 'danger'
  if (priority.toLowerCase() === 'warm') return 'warning'
  return 'neutral'
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-caption text-text-secondary">{label}</dt>
      <dd className="text-body-sm text-text-primary mt-1 font-medium break-words">
        {value || 'Not recorded'}
      </dd>
    </div>
  )
}

function LeadBackLink({ target }: { target: LeadReturnTarget }) {
  const content = <PageBackLinkContent>{target.label}</PageBackLinkContent>
  switch (target.path) {
    case '/marketing/lead-journal':
      return (
        <Link to={target.path} search={target.search} className={pageBackLinkClassName}>
          {content}
        </Link>
      )
    case '/marketing/lead-control':
      return (
        <Link to={target.path} search={target.search} className={pageBackLinkClassName}>
          {content}
        </Link>
      )
    case '/marketing/dashboard':
      return (
        <Link to={target.path} search={target.search} className={pageBackLinkClassName}>
          {content}
        </Link>
      )
    case '/marketing/pipeline':
      return (
        <Link to={target.path} search={target.search} className={pageBackLinkClassName}>
          {content}
        </Link>
      )
  }
}

function ActivityForm({
  leadId,
  userId,
  employeeId,
}: {
  leadId: number
  userId: number
  employeeId: string
}) {
  const client = useQueryClient()
  const toast = useToast()
  const [activityType, setActivityType] = useState<LeadActivityType>('internal_note')
  const [outcome, setOutcome] = useState<LeadActivityOutcome | ''>('')
  const [note, setNote] = useState('')
  const [nextAction, setNextAction] = useState('')
  const [followUp, setFollowUp] = useState('')
  const [followUpDate, setFollowUpDate] = useState('')
  const [formError, setFormError] = useState('')
  const [noteError, setNoteError] = useState('')
  const [followUpError, setFollowUpError] = useState('')
  const [dialogOpen, setDialogOpen] = useState(false)
  const save = useMutation({
    mutationFn: (input: LeadActivityInput) => marketingLeadsApi.createActivity(leadId, input),
    onSuccess: async () => {
      await Promise.all([
        client.invalidateQueries({
          queryKey: marketingLeadsQueryKeys.detail(userId, employeeId, leadId),
        }),
        client.invalidateQueries({ queryKey: marketingLeadsQueryKeys.lists(userId, employeeId) }),
        client.invalidateQueries({
          queryKey: marketingPipelineQueryKeys.lists(userId, employeeId),
        }),
        client.invalidateQueries({
          queryKey: marketingPipelineQueryKeys.details(userId, employeeId),
        }),
        client.invalidateQueries({
          queryKey: marketingOverviewQueryKeys.user(userId),
        }),
      ])
      setOutcome('')
      setNote('')
      setNextAction('')
      setFollowUp('')
      setFollowUpDate('')
      setFormError('')
      setNoteError('')
      setFollowUpError('')
      setDialogOpen(false)
      toast.showToast({
        title: 'Activity recorded',
        description: 'The lead timeline has been updated.',
        tone: 'success',
      })
    },
    onError: (error) => setFormError(presentError(error, 'form-submit').message),
  })

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setFormError('')
    setNoteError('')
    setFollowUpError('')
    if (!note.trim()) {
      setNoteError('Enter a note about this interaction.')
      document.getElementById('lead-activity-note')?.focus()
      return
    }
    if (Boolean(followUpDate) !== Boolean(followUp)) {
      setFollowUpError('Choose both a date and time, or leave both blank.')
      document.getElementById(followUpDate ? 'lead-follow-up-time' : 'lead-follow-up-date')?.focus()
      return
    }
    void save.mutate({
      activity_type: activityType,
      outcome,
      note: note.trim(),
      next_action: nextAction.trim(),
      next_follow_up_at: toIsoDateTime(followUpDate, followUp),
    })
  }

  return (
    <>
      <Button
        aria-label="Record activity"
        size="sm"
        leadingIcon={<MessageSquarePlus className="size-4" aria-hidden="true" />}
        onClick={() => {
          setFormError('')
          setNoteError('')
          setFollowUpError('')
          setDialogOpen(true)
        }}
      >
        <span className="hidden min-[361px]:inline min-[480px]:hidden">Record</span>
        <span className="hidden min-[480px]:inline">Record activity</span>
      </Button>
      <Dialog
        open={dialogOpen}
        onOpenChange={(open) => {
          if (!save.isPending) setDialogOpen(open)
        }}
        title="Record a touchpoint"
        description="Add an interaction and its next step to this lead’s timeline."
        size="lg"
        fitContent
        compactOnMobile
        dismissDisabled={save.isPending}
        closeOnBackdrop={false}
        closeLabel="Close activity form"
        footer={
          <>
            <Button
              variant="outline"
              disabled={save.isPending}
              onClick={() => setDialogOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" form="lead-activity-form" isLoading={save.isPending}>
              {save.isPending ? 'Recording…' : 'Record activity'}
            </Button>
          </>
        }
      >
        <form id="lead-activity-form" noValidate onSubmit={submit} className="space-y-4">
          {formError ? (
            <Alert tone="danger" role="alert" title="Activity was not recorded">
              {formError} Your details are still here.
            </Alert>
          ) : null}
          <FormSection className="tablet:grid-cols-2 grid gap-4">
            <DropdownSelect
              label="Activity type"
              value={activityType}
              options={activityTypes}
              onChange={(value) => setActivityType(value as LeadActivityType)}
            />
            <DropdownSelect
              label="Outcome"
              value={outcome}
              options={activityOutcomes}
              onChange={(value) => setOutcome(value as LeadActivityOutcome | '')}
            />
            <FormControl
              id="lead-activity-note"
              label="Activity note"
              required
              error={noteError}
              className="tablet:col-span-2"
            >
              <TextArea
                value={note}
                maxLength={2000}
                rows={4}
                placeholder="What happened and what should the team know?"
                onChange={(event) => {
                  setNote(event.target.value)
                  if (event.target.value.trim()) setNoteError('')
                }}
              />
            </FormControl>
            <FormControl id="lead-next-action" label="Next action">
              <TextInput
                value={nextAction}
                maxLength={255}
                placeholder="Optional next step"
                onChange={(event) => setNextAction(event.target.value)}
              />
            </FormControl>
            <FormControl id="lead-follow-up-date" label="Follow-up date">
              <DatePickerField
                value={followUpDate}
                onValueChange={(value) => {
                  setFollowUpDate(value)
                  setFollowUpError('')
                }}
                clearable
              />
            </FormControl>
            <FormControl id="lead-follow-up-time" label="Follow-up time">
              <TimePickerField
                value={followUp}
                onValueChange={(value) => {
                  setFollowUp(value)
                  setFollowUpError('')
                }}
                clearable
              />
            </FormControl>
            {followUpError ? (
              <p className="text-caption text-danger tablet:col-span-2" role="alert">
                {followUpError}
              </p>
            ) : null}
          </FormSection>
        </form>
      </Dialog>
    </>
  )
}

export function MarketingLeadDetailPage() {
  const search = useSearch({ from: '/_protected/marketing/leads-detail' }) as LeadDetailSearch
  const returnTarget = resolveLeadReturnContext(search.returnTo)
  const backLink = <LeadBackLink target={returnTarget} />
  const sessionQuery = useQuery(authSessionQueryOptions())
  const session = sessionQuery.data
  const userId = session?.user.id ?? 0
  const employeeId = session?.employee.employee_id ?? ''
  const leadId = Number(search.id)
  const canView = Boolean(session && hasPermission(session.permissions, 'leads', 'view'))
  const canUpdate = Boolean(session && hasPermission(session.permissions, 'leads', 'update'))
  const canCreateActivity = Boolean(
    session && hasPermission(session.permissions, 'leads', 'create'),
  )
  const leadQuery = useQuery({
    ...marketingLeadsQueries.detail(userId, employeeId, leadId),
    enabled: canView && Number.isSafeInteger(leadId) && leadId > 0,
  })
  const assignmentHistoryQuery = useQuery({
    ...marketingLeadsQueries.assignmentHistory(userId, employeeId, leadId),
    enabled: canView && Number.isSafeInteger(leadId) && leadId > 0,
  })
  const client = useQueryClient()
  const toast = useToast()
  const [stageError, setStageError] = useState('')
  const updateStage = useMutation({
    mutationFn: (status: LeadStage) => marketingPipelineApi.updateStatus(leadId, status),
    onSuccess: async () => {
      await Promise.all([
        client.invalidateQueries({
          queryKey: marketingLeadsQueryKeys.detail(userId, employeeId, leadId),
        }),
        client.invalidateQueries({ queryKey: marketingLeadsQueryKeys.lists(userId, employeeId) }),
        client.invalidateQueries({
          queryKey: marketingPipelineQueryKeys.lists(userId, employeeId),
        }),
        client.invalidateQueries({
          queryKey: marketingPipelineQueryKeys.details(userId, employeeId),
        }),
        client.invalidateQueries({
          queryKey: marketingOverviewQueryKeys.user(userId),
        }),
      ])
      setStageError('')
      toast.showToast({ title: 'Lead stage updated', tone: 'success' })
    },
    onError: (error) => setStageError(presentError(error, 'form-submit').message),
  })
  const lead = leadQuery.data?.lead
  const activityTimeline = leadQuery.data?.activity_timeline ?? []

  if (!search.id) {
    return (
      <PageLayout
        title="Lead details"
        subtitle="The notification or link did not include a valid lead ID."
        backLink={backLink}
        actionsInline
      >
        <Card>
          <EmptyState
            title="Lead link is incomplete"
            description={`Return to ${returnTarget.label} and open a lead from the list.`}
          />
        </Card>
      </PageLayout>
    )
  }

  if (leadQuery.isPending) {
    return (
      <PageLayout
        title="Lead details"
        subtitle="Loading the current lead record from the server."
        backLink={backLink}
        actionsInline
      >
        <div
          className="wide:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] grid gap-5"
          aria-label="Loading lead details"
        >
          <Card className="space-y-4">
            <Skeleton className="h-7 w-2/3" />
            <Skeleton className="h-5 w-1/2" />
            <Skeleton className="h-40 w-full" />
          </Card>
          <Card className="space-y-4">
            <Skeleton className="h-7 w-1/2" />
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-24 w-full" />
          </Card>
        </div>
      </PageLayout>
    )
  }

  if (!lead) {
    return (
      <PageLayout
        title="Lead details"
        subtitle="The record is loaded directly from the shared Marketing backend."
        backLink={backLink}
        actionsInline
      >
        <Card>
          <ErrorState
            title={leadQuery.isError ? 'Lead details could not load' : 'Lead record not found'}
            error={leadQuery.error}
            description={
              leadQuery.isError
                ? undefined
                : 'The lead is no longer available in your access scope.'
            }
            action={
              leadQuery.isError ? (
                <Button variant="outline" onClick={() => void leadQuery.refetch()}>
                  Try again
                </Button>
              ) : undefined
            }
          />
        </Card>
      </PageLayout>
    )
  }

  return (
    <PageLayout
      title={lead.full_name}
      subtitle={`Lead ${lead.id} · ${lead.division_label} · ${lead.source_label}`}
      leading={<UserRound className="text-nav-area-marketing size-5" aria-hidden="true" />}
      backLink={backLink}
      actionsInline
      actions={<StatusChip label={lead.status_label} tone="primary" />}
    >
      <div className="space-y-5">
        {leadQuery.isError ? (
          <Alert tone="warning" role="status" title="Showing saved lead details">
            The latest refresh failed. Current details remain visible; retry when your connection is
            ready.
            <Button
              size="sm"
              variant="outline"
              className="ml-3"
              onClick={() => void leadQuery.refetch()}
            >
              Try again
            </Button>
          </Alert>
        ) : null}
        <div className="wide:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] grid min-w-0 gap-5">
          <div className="min-w-0 space-y-5">
            <Card className="space-y-5">
              <div className="flex min-w-0 flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-overline text-nav-area-marketing font-semibold">
                    Lead profile
                  </p>
                  <h2 className="text-h2 text-text-primary mt-1 font-semibold break-words">
                    {lead.full_name}
                  </h2>
                </div>
                <div className="flex flex-wrap gap-2">
                  <StatusChip label={lead.status_label} tone="primary" />
                  <StatusChip
                    label={lead.priority || 'Priority not set'}
                    tone={toneForPriority(lead.priority)}
                  />
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                {lead.phone ? (
                  <a
                    className="text-body-sm text-nav-area-marketing rounded-control border-border-subtle hover:bg-nav-area-marketing-soft inline-flex min-h-10 items-center gap-2 border px-3"
                    href={`tel:${lead.phone}`}
                  >
                    <Phone className="size-4" aria-hidden="true" />
                    {lead.phone}
                  </a>
                ) : null}
                {lead.email ? (
                  <a
                    className="text-body-sm text-nav-area-marketing rounded-control border-border-subtle hover:bg-nav-area-marketing-soft inline-flex min-h-10 max-w-full min-w-0 items-center gap-2 border px-3"
                    href={`mailto:${lead.email}`}
                  >
                    <Mail className="size-4 shrink-0" aria-hidden="true" />
                    <span className="truncate">{lead.email}</span>
                  </a>
                ) : null}
              </div>
              <dl className="border-border-subtle phone:grid-cols-2 grid min-w-0 gap-x-5 gap-y-4 border-t pt-4">
                <Info label="Division" value={lead.division_label} />
                <Info label="Attribution source" value={lead.source_label} />
                <Info label="Campaign" value={lead.campaign_name ?? 'Not linked'} />
                <Info label="Referral partner" value={lead.referral_partner_name ?? 'Not linked'} />
                <Info
                  label="Assigned representative"
                  value={lead.assigned_to_name ?? 'Unassigned'}
                />
                <Info label="Branch" value={lead.branch_name ?? 'Not recorded'} />
                <Info label="Budget range" value={lead.budget_range || 'Not recorded'} />
                <Info label="Estimated value" value={money(lead.estimated_value)} />
                <Info label="Lead score" value={`${lead.score} / 100`} />
                <Info label="Created" value={fullDate(lead.created_at)} />
              </dl>
              {lead.location ? (
                <p className="text-body-sm text-text-secondary flex items-start gap-2">
                  <MapPin className="text-text-muted mt-0.5 size-4 shrink-0" aria-hidden="true" />
                  {lead.location}
                </p>
              ) : null}
              {lead.notes ? (
                <div className="bg-surface-muted rounded-control p-3">
                  <p className="text-caption text-text-secondary font-semibold">Existing notes</p>
                  <p className="text-body-sm text-text-primary mt-1 whitespace-pre-wrap">
                    {lead.notes}
                  </p>
                </div>
              ) : null}
              {lead.tags.length ? (
                <div className="flex flex-wrap gap-2">
                  {lead.tags.map((tag) => (
                    <StatusChip key={tag} label={tag} tone="neutral" dense />
                  ))}
                </div>
              ) : null}
            </Card>
            <Card className="space-y-4">
              <div className="flex items-start gap-3">
                <span className="bg-warning-subtle text-warning-foreground rounded-control flex size-10 shrink-0 items-center justify-center">
                  <ShieldAlert className="size-5" aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1">
                  <h2 className="text-h3 text-text-primary font-semibold">Follow-up status</h2>
                  <p className="text-body-sm text-text-secondary mt-1">
                    {lead.sla_status || 'No SLA state provided'}
                  </p>
                </div>
                {lead.is_sla_breached ? (
                  <StatusChip label="Response overdue" tone="danger" />
                ) : null}
              </div>
              {canUpdate ? (
                <div className="max-w-sm">
                  <DropdownSelect
                    label="Pipeline stage"
                    value={lead.status}
                    options={LEAD_STAGES.map((status) => ({
                      value: status,
                      label: stageLabels[status],
                    }))}
                    disabled={updateStage.isPending}
                    onChange={(status) => {
                      setStageError('')
                      void updateStage.mutate(status as LeadStage)
                    }}
                  />
                  {stageError ? (
                    <p className="text-body-sm text-danger mt-1.5" role="alert">
                      {stageError}
                    </p>
                  ) : null}
                </div>
              ) : null}
              <dl className="phone:grid-cols-2 grid gap-4">
                <Info label="First contact" value={fullDate(lead.first_contact_at)} />
                <Info label="Last contact" value={fullDate(lead.last_contact_at)} />
                <Info label="Next follow-up" value={fullDate(lead.next_follow_up_at)} />
                <Info label="Next action" value={lead.next_action || 'Not recorded'} />
              </dl>
            </Card>
          </div>
          <div className="min-w-0 space-y-5">
            <Card className="space-y-4">
              <section aria-labelledby="lead-activity-heading" className="space-y-4">
                <div className="flex min-w-0 flex-col gap-3 min-[480px]:flex-row min-[480px]:items-center min-[480px]:justify-between">
                  <div className="min-w-0">
                    <p className="text-overline text-nav-area-marketing font-semibold">History</p>
                    <h2
                      id="lead-activity-heading"
                      className="text-h2 text-text-primary mt-1 font-semibold"
                    >
                      Activity timeline
                    </h2>
                  </div>
                  <div className="flex items-center justify-between gap-2 min-[480px]:shrink-0 min-[480px]:justify-end">
                    <span className="border-border-subtle bg-surface-muted text-caption text-text-secondary rounded-pill border px-2.5 py-1">
                      {activityTimeline.length}{' '}
                      {activityTimeline.length === 1 ? 'record' : 'records'}
                    </span>
                    {canCreateActivity ? (
                      <ActivityForm
                        key={lead.id}
                        leadId={lead.id}
                        userId={userId}
                        employeeId={employeeId}
                      />
                    ) : null}
                  </div>
                </div>
                {activityTimeline.length ? (
                  <ol className="divide-border-subtle divide-y">
                    {activityTimeline.map((activity) => (
                      <li
                        key={activity.id}
                        className="grid min-w-0 grid-cols-[2.25rem_minmax(0,1fr)] gap-3 py-4 first:pt-1 last:pb-1"
                      >
                        <span className="bg-nav-area-marketing-soft text-nav-area-marketing rounded-control mt-0.5 flex size-9 shrink-0 items-center justify-center">
                          <CalendarClock className="size-4" aria-hidden="true" />
                        </span>
                        <div className="min-w-0">
                          <div className="flex min-w-0 flex-col gap-y-1 min-[480px]:flex-row min-[480px]:items-start min-[480px]:justify-between min-[480px]:gap-x-3">
                            <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                              <h3 className="text-label text-text-primary font-semibold">
                                {activity.activity_type_display}
                              </h3>
                              {activity.outcome_display ? (
                                <StatusChip dense label={activity.outcome_display} tone="neutral" />
                              ) : null}
                            </div>
                            <time
                              className="text-caption text-text-muted min-[480px]:shrink-0 min-[480px]:text-right"
                              dateTime={activity.created_at}
                            >
                              {fullDate(activity.created_at)}
                            </time>
                          </div>
                          <p className="text-body-sm text-text-secondary mt-2 break-words whitespace-pre-wrap">
                            {activity.note}
                          </p>
                          {activity.from_status && activity.to_status ? (
                            <p className="text-caption text-text-secondary mt-3">
                              <span className="text-text-muted">Pipeline stage</span>{' '}
                              {stageLabels[activity.from_status as LeadStage] ??
                                activity.from_status}{' '}
                              <span className="text-text-muted">→</span>{' '}
                              {stageLabels[activity.to_status as LeadStage] ?? activity.to_status}
                            </p>
                          ) : null}
                          {activity.next_action ? (
                            <div className="border-border-subtle bg-surface-muted/60 rounded-control mt-3 border px-3 py-2">
                              <p className="text-caption text-text-muted">Next action</p>
                              <p className="text-body-sm text-text-primary mt-0.5 break-words">
                                {activity.next_action}
                              </p>
                            </div>
                          ) : null}
                          <p className="text-caption text-text-muted mt-3">
                            Recorded by {activity.created_by || 'the team'}
                          </p>
                        </div>
                      </li>
                    ))}
                  </ol>
                ) : (
                  <EmptyState
                    title="No activity recorded"
                    description="Follow-up calls, messages and notes will appear here."
                  />
                )}
              </section>
            </Card>
            <Card className="space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-overline text-nav-area-marketing font-semibold">Ownership</p>
                  <h2 className="text-h2 text-text-primary mt-1 font-semibold">
                    Assignment history
                  </h2>
                </div>
                <span className="text-caption text-text-secondary">
                  {assignmentHistoryQuery.data?.results.length ?? 0} changes
                </span>
              </div>
              {assignmentHistoryQuery.isPending ? (
                <div className="space-y-2" aria-label="Loading assignment history">
                  <Skeleton className="h-12 w-full" />
                  <Skeleton className="h-12 w-full" />
                </div>
              ) : assignmentHistoryQuery.isError ? (
                <Alert tone="warning" title="Assignment history could not load" role="status">
                  Lead details are available.{' '}
                  <Button
                    size="sm"
                    variant="outline"
                    className="ml-2"
                    onClick={() => void assignmentHistoryQuery.refetch()}
                  >
                    Try again
                  </Button>
                </Alert>
              ) : assignmentHistoryQuery.data?.results.length ? (
                <ol className="divide-border-subtle divide-y">
                  {assignmentHistoryQuery.data.results.map((item) => (
                    <li key={item.id} className="py-3 first:pt-0 last:pb-0">
                      <p className="text-body-sm text-text-primary font-medium">
                        {item.previous_assignee_name || 'Unassigned'}{' '}
                        <span className="text-text-muted">→</span>{' '}
                        {item.assignee_name || 'Unassigned'}
                      </p>
                      <p className="text-caption text-text-secondary mt-1">
                        {item.source.replaceAll('_', ' ')} · {item.actor_name || 'System'} ·{' '}
                        {fullDate(item.created_at)}
                      </p>
                    </li>
                  ))}
                </ol>
              ) : (
                <EmptyState
                  title="No assignment changes"
                  description="Ownership changes will appear here when a lead is assigned or reassigned."
                />
              )}
            </Card>
          </div>
        </div>
      </div>
    </PageLayout>
  )
}
