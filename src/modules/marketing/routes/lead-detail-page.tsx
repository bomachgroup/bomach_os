import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { ArrowLeft, CalendarClock, Mail, MapPin, Phone, ShieldAlert, UserRound } from 'lucide-react'

import { authSessionQueryOptions, hasPermission } from '@/shared/auth/session'
import { useToast } from '@/shared/feedback/use-toast'
import { Alert } from '@/shared/ui/alert'
import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'
import { DropdownSelect } from '@/shared/ui/dropdown-select'
import { EmptyState, ErrorState, Skeleton } from '@/shared/ui/feedback-states'
import { FormControl, TextArea, TextInput } from '@/shared/ui/form-control'
import { PageLayout } from '@/shared/ui/page-layout'
import { StatusChip, type StatusTone } from '@/shared/ui/status-chip'
import { marketingOverviewQueryKeys } from '../features/overview/overview.queries'
import {
  LEAD_STAGES,
  marketingPipelineApi,
  type LeadActivityInput,
  type LeadStage,
} from '../features/pipeline/pipeline.api'
import {
  marketingPipelineQueryKeys,
  marketingPipelineQueries,
} from '../features/pipeline/pipeline.queries'
import { type LeadDetailSearch } from '../features/pipeline/pipeline.search'

const stageLabels: Record<LeadStage, string> = {
  new: 'New',
  contacted: 'Contacted',
  qualified: 'Qualified',
  proposal_sent: 'Proposal sent',
  negotiation: 'Negotiation',
  won: 'Won',
  lost: 'Lost',
}

const activityTypes = [
  { value: 'phone_call', label: 'Phone call' },
  { value: 'whatsapp', label: 'WhatsApp' },
  { value: 'email', label: 'Email' },
  { value: 'meeting', label: 'Meeting' },
  { value: 'site_inspection', label: 'Site inspection' },
  { value: 'proposal_sent', label: 'Proposal sent' },
  { value: 'payment_update', label: 'Payment update' },
  { value: 'internal_note', label: 'Internal note' },
]

const activityOutcomes = [
  { value: '', label: 'No outcome recorded' },
  { value: 'connected', label: 'Connected' },
  { value: 'no_answer', label: 'No answer' },
  { value: 'interested', label: 'Interested' },
  { value: 'needs_follow_up', label: 'Needs follow-up' },
  { value: 'inspection_booked', label: 'Inspection booked' },
  { value: 'proposal_requested', label: 'Proposal requested' },
  { value: 'payment_discussion', label: 'Payment discussion' },
  { value: 'not_interested', label: 'Not interested' },
]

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
  const [activityType, setActivityType] = useState('internal_note')
  const [outcome, setOutcome] = useState('')
  const [note, setNote] = useState('')
  const [nextAction, setNextAction] = useState('')
  const [followUp, setFollowUp] = useState('')
  const [formError, setFormError] = useState('')
  const save = useMutation({
    mutationFn: (input: LeadActivityInput) => marketingPipelineApi.createActivity(leadId, input),
    onSuccess: async () => {
      await Promise.all([
        client.invalidateQueries({
          queryKey: marketingPipelineQueryKeys.detail(userId, employeeId, leadId),
        }),
        client.invalidateQueries({
          queryKey: marketingPipelineQueryKeys.lists(userId, employeeId),
        }),
        client.invalidateQueries({
          queryKey: marketingOverviewQueryKeys.user(userId),
        }),
      ])
      setOutcome('')
      setNote('')
      setNextAction('')
      setFollowUp('')
      setFormError('')
      toast.showToast({
        title: 'Activity recorded',
        description: 'The lead timeline has been updated.',
        tone: 'success',
      })
    },
    onError: (error) => {
      setFormError(
        error instanceof Error ? error.message : 'The activity could not be recorded. Try again.',
      )
    },
  })

  return (
    <Card className="space-y-4">
      <div>
        <p className="text-overline text-nav-area-marketing font-semibold">Lead activity</p>
        <h2 className="text-h2 text-text-primary mt-1 font-semibold">Record a touchpoint</h2>
        <p className="text-body-sm text-text-secondary mt-1">
          Keep follow-up context with the lead timeline.
        </p>
      </div>
      <div className="tablet:grid-cols-2 grid gap-4">
        <DropdownSelect
          label="Activity type"
          value={activityType}
          options={activityTypes}
          onChange={setActivityType}
        />
        <DropdownSelect
          label="Outcome"
          value={outcome}
          options={activityOutcomes}
          onChange={setOutcome}
        />
      </div>
      <FormControl id="lead-activity-note" label="Activity note" required>
        <TextArea
          value={note}
          maxLength={2000}
          rows={3}
          placeholder="What happened and what should the team know?"
          onChange={(event) => setNote(event.target.value)}
        />
      </FormControl>
      <div className="tablet:grid-cols-2 grid gap-4">
        <FormControl id="lead-next-action" label="Next action">
          <TextInput
            value={nextAction}
            maxLength={255}
            placeholder="Optional next step"
            onChange={(event) => setNextAction(event.target.value)}
          />
        </FormControl>
        <FormControl id="lead-follow-up" label="Next follow-up">
          <TextInput
            type="datetime-local"
            value={followUp}
            onChange={(event) => setFollowUp(event.target.value)}
          />
        </FormControl>
      </div>
      {formError ? (
        <Alert tone="danger" role="alert" title="Activity was not recorded">
          {formError}
        </Alert>
      ) : null}
      <div className="flex justify-end">
        <Button
          disabled={save.isPending || !note.trim()}
          onClick={() => {
            if (!note.trim()) return
            setFormError('')
            void save.mutate({
              activity_type: activityType,
              outcome,
              note: note.trim(),
              next_action: nextAction.trim(),
              next_follow_up_at: followUp ? new Date(followUp).toISOString() : null,
            })
          }}
        >
          {save.isPending ? 'Recording…' : 'Record activity'}
        </Button>
      </div>
    </Card>
  )
}

export function MarketingLeadDetailPage() {
  const search = useSearch({ from: '/_protected/marketing/leads-detail' }) as LeadDetailSearch
  const navigate = useNavigate({ from: '/_protected/marketing/leads-detail' })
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
    ...marketingPipelineQueries.detail(userId, employeeId, leadId),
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
          queryKey: marketingPipelineQueryKeys.detail(userId, employeeId, leadId),
        }),
        client.invalidateQueries({
          queryKey: marketingPipelineQueryKeys.lists(userId, employeeId),
        }),
        client.invalidateQueries({
          queryKey: marketingOverviewQueryKeys.user(userId),
        }),
      ])
      setStageError('')
      toast.showToast({ title: 'Lead stage updated', tone: 'success' })
    },
    onError: (error) =>
      setStageError(
        error instanceof Error ? error.message : 'The lead stage could not be updated.',
      ),
  })
  const lead = leadQuery.data?.lead
  const activityTimeline = leadQuery.data?.activity_timeline ?? []

  if (!search.id) {
    return (
      <PageLayout
        title="Lead details"
        subtitle="The notification or link did not include a valid lead ID."
      >
        <Card>
          <EmptyState
            title="Lead link is incomplete"
            description="Return to the pipeline and open a lead from the list."
            action={
              <Button onClick={() => void navigate({ to: '/marketing/pipeline' })}>
                Return to pipeline
              </Button>
            }
          />
        </Card>
      </PageLayout>
    )
  }

  if (leadQuery.isPending) {
    return (
      <PageLayout title="Lead details" subtitle="Loading the current lead record from the server.">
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
              <div className="flex flex-wrap justify-center gap-2">
                {leadQuery.isError ? (
                  <Button variant="outline" onClick={() => void leadQuery.refetch()}>
                    Try again
                  </Button>
                ) : null}
                <Button
                  variant="outline"
                  onClick={() => void navigate({ to: '/marketing/pipeline' })}
                >
                  <ArrowLeft className="size-4" />
                  Back to pipeline
                </Button>
              </div>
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
      actions={<StatusChip label={lead.status_label} tone="primary" />}
    >
      <div className="space-y-5">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => void navigate({ to: '/marketing/pipeline' })}
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          Back to pipeline
        </Button>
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
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-overline text-nav-area-marketing font-semibold">History</p>
                  <h2 className="text-h2 text-text-primary mt-1 font-semibold">
                    Activity timeline
                  </h2>
                </div>
                <span className="text-caption text-text-secondary">
                  {activityTimeline.length} records
                </span>
              </div>
              {activityTimeline.length ? (
                <ol className="divide-border-subtle divide-y">
                  {activityTimeline.map((activity) => (
                    <li key={activity.id} className="flex min-w-0 gap-3 py-4 first:pt-1 last:pb-1">
                      <span className="bg-nav-area-marketing-soft text-nav-area-marketing rounded-control mt-0.5 flex size-9 shrink-0 items-center justify-center">
                        <CalendarClock className="size-4" aria-hidden="true" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
                          <h3 className="text-label text-text-primary font-semibold">
                            {activity.activity_type_display}
                          </h3>
                          <time
                            className="text-caption text-text-muted"
                            dateTime={activity.created_at}
                          >
                            {fullDate(activity.created_at)}
                          </time>
                        </div>
                        {activity.outcome_display ? (
                          <StatusChip
                            className="mt-2"
                            dense
                            label={activity.outcome_display}
                            tone="neutral"
                          />
                        ) : null}
                        <p className="text-body-sm text-text-secondary mt-2 whitespace-pre-wrap">
                          {activity.note}
                        </p>
                        {activity.from_status && activity.to_status ? (
                          <p className="text-caption text-text-muted mt-2">
                            Stage changed from{' '}
                            {stageLabels[activity.from_status as LeadStage] ?? activity.from_status}{' '}
                            to {stageLabels[activity.to_status as LeadStage] ?? activity.to_status}
                          </p>
                        ) : null}
                        {activity.next_action ? (
                          <p className="text-caption text-text-secondary mt-2">
                            Next: {activity.next_action}
                          </p>
                        ) : null}
                        <p className="text-caption text-text-muted mt-2">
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
            </Card>
            {canCreateActivity ? (
              <ActivityForm leadId={lead.id} userId={userId} employeeId={employeeId} />
            ) : null}
          </div>
        </div>
      </div>
    </PageLayout>
  )
}
