import { useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { CalendarDays, Check, ClipboardList, Plus } from 'lucide-react'

import { authSessionQueryOptions, hasPermission } from '@/shared/auth/session'
import { presentError } from '@/shared/errors'
import { Alert } from '@/shared/ui/alert'
import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'
import { DatePickerField } from '@/shared/ui/date-picker-field'
import { Dialog } from '@/shared/ui/dialog'
import { DropdownSelect, type DropdownSelectOption } from '@/shared/ui/dropdown-select'
import { EmptyState, ErrorState, Skeleton } from '@/shared/ui/feedback-states'
import { FormControl, TextArea, TextInput } from '@/shared/ui/form-control'
import { FormSection } from '@/shared/ui/form-section'
import { ResponsivePageActionLabel } from '@/shared/ui/page-header'
import { PageLayout } from '@/shared/ui/page-layout'
import { StatusChip, type StatusTone } from '@/shared/ui/status-chip'
import {
  marketingMeetingsApi,
  type MarketingMeeting,
  type MeetingsResponse,
  type MeetingAction,
  type MeetingDecision,
} from '../features/meetings/meetings.api'
import {
  marketingMeetingsKeys,
  marketingMeetingsQueries,
} from '../features/meetings/meetings.queries'
import type { MarketingMeetingsSearch } from '../features/meetings/meetings.search'

function localDate() {
  const date = new Date()
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

function dateLabel(value: string | null | undefined) {
  if (!value) return 'No due date'
  const date = new Date(`${value.slice(0, 10)}T00:00:00`)
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat('en-NG', { dateStyle: 'medium' }).format(date)
}

function statusTone(status: string): StatusTone {
  if (status === 'completed' || status === 'done') return 'success'
  if (status === 'cancelled') return 'danger'
  if (status === 'in_progress' || status === 'scheduled' || status === 'open') return 'warning'
  return 'neutral'
}

const meetingStatusOptions: DropdownSelectOption[] = [
  { value: 'upcoming', label: 'Upcoming' },
  { value: 'scheduled', label: 'Scheduled' },
  { value: 'completed', label: 'Completed' },
  { value: 'cancelled', label: 'Cancelled' },
  { value: 'all', label: 'All meetings' },
]

function MeetingFormDialog({
  data,
  meeting,
  onClose,
  onSave,
  saving,
  error,
}: {
  data: MeetingsResponse
  meeting?: MarketingMeeting
  onClose: () => void
  onSave: (input: Record<string, unknown>) => void
  saving: boolean
  error: string
}) {
  const [title, setTitle] = useState(meeting?.title ?? '')
  const [agenda, setAgenda] = useState(meeting?.agenda ?? '')
  const [branchId, setBranchId] = useState(
    meeting?.branch_id ? String(meeting.branch_id) : meeting?.campaign_id ? 'company' : '',
  )
  const [campaignId, setCampaignId] = useState(
    meeting?.campaign_id ? String(meeting.campaign_id) : '',
  )
  const [meetingDate, setMeetingDate] = useState(meeting?.meeting_date ?? localDate())
  const [meetingTime, setMeetingTime] = useState(meeting?.meeting_time ?? '10:00')
  const [durationMinutes, setDurationMinutes] = useState(String(meeting?.duration_minutes ?? 60))
  const [meetingType, setMeetingType] = useState(meeting?.meeting_type ?? 'general_marketing')
  const [attendeeIds, setAttendeeIds] = useState<number[]>(
    meeting?.attendees?.map((attendee) => attendee.user_id) ?? [],
  )
  const [expectedOutcome, setExpectedOutcome] = useState(meeting?.expected_outcome ?? '')
  const [location, setLocation] = useState(meeting?.location ?? '')
  const [validation, setValidation] = useState('')
  function clearValidation() {
    setValidation('')
  }
  const matchingCampaigns = data.campaigns.filter(
    (campaign) =>
      !branchId ||
      (branchId === 'company'
        ? campaign.branch_id === null
        : campaign.branch_id === Number(branchId)),
  )
  const matchingStaff = data.staff.filter(
    (person) =>
      !branchId ||
      branchId === 'company' ||
      !person.branch_id ||
      person.branch_id === Number(branchId),
  )
  function submit(event: FormEvent) {
    event.preventDefault()
    if (title.trim().length < 3)
      return setValidation('Enter a meeting title of at least 3 characters.')
    if (!agenda.trim())
      return setValidation('Add an agenda so attendees know what the meeting covers.')
    if (!branchId) return setValidation('Choose an owning branch or a company-wide campaign scope.')
    if (branchId === 'company' && !campaignId)
      return setValidation('A standalone meeting must have an owning branch.')
    if (meetingDate < localDate() && meetingDate !== meeting?.meeting_date)
      return setValidation('Meeting date cannot be in the past.')
    const selectedCampaign = data.campaigns.find((campaign) => campaign.id === Number(campaignId))
    const selectedBranchId = branchId === 'company' ? null : Number(branchId)
    if (campaignId && selectedCampaign?.branch_id !== selectedBranchId)
      return setValidation('Choose a campaign owned by the selected branch or company scope.')
    setValidation('')
    onSave({
      title: title.trim(),
      agenda: agenda.trim(),
      branch_id: selectedBranchId,
      campaign_id: campaignId ? Number(campaignId) : null,
      meeting_date: meetingDate,
      meeting_time: meetingTime,
      duration_minutes: Number(durationMinutes),
      ...(meeting ? {} : { status: 'scheduled' }),
      location_type: location.trim() ? 'physical' : 'virtual',
      location: location.trim(),
      meeting_type: meetingType,
      attendee_ids: attendeeIds,
      expected_outcome: expectedOutcome.trim(),
    })
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !saving) onClose()
      }}
      title={meeting ? 'Edit Marketing meeting' : 'Schedule a Marketing meeting'}
      description={
        meeting
          ? 'Update the meeting details, branch, attendees, and expected outcome.'
          : 'Choose the owning branch, attendees, and the outcome this meeting should produce.'
      }
      size="lg"
      dismissDisabled={saving}
      footer={
        <>
          <Button variant="outline" disabled={saving} onClick={onClose}>
            Cancel
          </Button>
          <Button
            form="marketing-meeting-form"
            type="submit"
            isLoading={saving}
            leadingIcon={<CalendarDays className="size-4" />}
          >
            {meeting ? 'Save changes' : 'Schedule meeting'}
          </Button>
        </>
      }
    >
      <form id="marketing-meeting-form" noValidate onSubmit={submit} className="space-y-4">
        {error || validation ? (
          <Alert
            tone="danger"
            role="alert"
            title={meeting ? 'Meeting changes were not saved' : 'Meeting was not scheduled'}
          >
            {error || validation}
          </Alert>
        ) : null}
        <FormSection className="space-y-4">
          <div className="tablet:grid-cols-2 grid gap-4">
            <FormControl id="meeting-title" label="Meeting title" required>
              <TextInput
                value={title}
                onChange={(event) => {
                  clearValidation()
                  setTitle(event.target.value)
                }}
                maxLength={180}
                placeholder="e.g. Monthly campaign review"
              />
            </FormControl>
            <FormControl id="meeting-type" label="Meeting type">
              <DropdownSelect
                value={meetingType}
                options={data.meeting_types.map((item) => ({
                  value: item.value,
                  label: item.label,
                }))}
                onChange={(value) => {
                  clearValidation()
                  setMeetingType(value)
                }}
              />
            </FormControl>
            <FormControl id="meeting-branch" label="Owning branch" required>
              <DropdownSelect
                value={branchId}
                options={[
                  { value: '', label: 'Choose a branch' },
                  { value: 'company', label: 'Company-wide campaign' },
                  ...data.branches.map((branch) => ({
                    value: String(branch.id),
                    label: branch.name,
                  })),
                ]}
                onChange={(value) => {
                  clearValidation()
                  setBranchId(value)
                  setCampaignId('')
                  setAttendeeIds([])
                }}
              />
            </FormControl>
            <FormControl id="meeting-campaign" label="Campaign (optional)">
              <DropdownSelect
                value={campaignId}
                options={[
                  { value: '', label: 'Standalone meeting' },
                  ...matchingCampaigns.map((campaign) => ({
                    value: String(campaign.id),
                    label: campaign.name,
                  })),
                ]}
                onChange={(nextId) => {
                  clearValidation()
                  setCampaignId(nextId)
                  const campaign = data.campaigns.find((item) => item.id === Number(nextId))
                  if (campaign)
                    setBranchId(campaign.branch_id ? String(campaign.branch_id) : 'company')
                }}
              />
            </FormControl>
            <FormControl id="meeting-date" label="Date" required>
              <DatePickerField
                id="meeting-date"
                value={meetingDate}
                onValueChange={(value) => {
                  clearValidation()
                  setMeetingDate(value)
                }}
                min={meeting ? undefined : localDate()}
              />
            </FormControl>
            <FormControl id="meeting-time" label="Start time" required>
              <TextInput
                id="meeting-time"
                type="time"
                value={meetingTime}
                onChange={(event) => {
                  clearValidation()
                  setMeetingTime(event.target.value)
                }}
              />
            </FormControl>
            <FormControl id="meeting-duration" label="Duration">
              <DropdownSelect
                value={durationMinutes}
                options={[
                  ...[15, 30, 45, 60, 90, 120].map((minutes) => ({
                    value: String(minutes),
                    label: `${minutes} minutes`,
                  })),
                  ...([15, 30, 45, 60, 90, 120].includes(Number(durationMinutes))
                    ? []
                    : [{ value: durationMinutes, label: `${durationMinutes} minutes` }]),
                ]}
                onChange={(value) => {
                  clearValidation()
                  setDurationMinutes(value)
                }}
              />
            </FormControl>
          </div>
          <FormControl id="meeting-agenda" label="Agenda" required>
            <TextArea
              value={agenda}
              onChange={(event) => {
                clearValidation()
                setAgenda(event.target.value)
              }}
              rows={3}
              maxLength={3000}
              placeholder="Topics, questions, and decisions to prepare for."
            />
          </FormControl>
          <div className="tablet:grid-cols-2 grid gap-4">
            <FormControl id="meeting-outcome" label="Expected outcome">
              <TextArea
                value={expectedOutcome}
                onChange={(event) => {
                  clearValidation()
                  setExpectedOutcome(event.target.value)
                }}
                rows={3}
                placeholder="What should be clear or decided by the end?"
              />
            </FormControl>
            <FormControl id="meeting-location" label="Location or meeting link">
              <TextInput
                value={location}
                onChange={(event) => {
                  clearValidation()
                  setLocation(event.target.value)
                }}
                placeholder="Room, venue, or video link"
              />
            </FormControl>
          </div>
        </FormSection>
        <FormSection className="space-y-3">
          <div>
            <h3 className="text-h3 font-semibold">Attendees</h3>
            <p className="text-body-sm text-text-secondary">
              Only active staff with access to the selected branch can be added.
            </p>
          </div>
          {!branchId ? (
            <p className="text-body-sm text-text-muted">Choose a branch to see eligible staff.</p>
          ) : matchingStaff.length ? (
            <div className="phone:grid-cols-2 grid max-h-52 gap-2 overflow-y-auto">
              {matchingStaff.map((person) => (
                <label
                  key={person.id}
                  className="rounded-control bg-surface flex min-w-0 cursor-pointer items-center gap-2 p-2"
                >
                  <input
                    type="checkbox"
                    className="accent-primary size-4"
                    checked={attendeeIds.includes(person.id)}
                    onChange={(event) => {
                      clearValidation()
                      setAttendeeIds((current) =>
                        event.target.checked
                          ? [...current, person.id]
                          : current.filter((id) => id !== person.id),
                      )
                    }}
                  />
                  <span className="text-body-sm truncate font-medium">{person.name}</span>
                </label>
              ))}
            </div>
          ) : (
            <p className="text-body-sm text-text-muted">
              No eligible staff were returned for this branch.
            </p>
          )}
        </FormSection>
      </form>
    </Dialog>
  )
}

function MeetingDetailDialog({
  meeting,
  staff,
  canUpdate,
  canEdit,
  loading,
  feedback,
  onEdit,
  onRetry,
  onClose,
  onUpdate,
  onCreateAction,
  onUpdateAction,
  onCreateDecision,
  saving,
  error,
}: {
  meeting: MarketingMeeting | undefined
  staff: Array<{ id: number; employee_id: number; name: string; branch_id: number | null }>
  canUpdate: boolean
  canEdit: boolean
  loading: boolean
  feedback: { tone: 'success' | 'danger'; title: string; message: string } | null
  onEdit: () => void
  onRetry: () => void
  onClose: () => void
  onUpdate: (input: Record<string, unknown>) => void
  onCreateAction: (input: Record<string, unknown>) => Promise<unknown>
  onUpdateAction: (actionId: number, input: Record<string, unknown>) => Promise<unknown>
  onCreateDecision: (input: Record<string, unknown>) => Promise<unknown>
  saving: boolean
  error: unknown
}) {
  const [showActionForm, setShowActionForm] = useState(false)
  const [showDecisionForm, setShowDecisionForm] = useState(false)
  const [actionTitle, setActionTitle] = useState('')
  const [actionOwner, setActionOwner] = useState('')
  const [actionDue, setActionDue] = useState('')
  const [decisionText, setDecisionText] = useState('')
  const [decisionOwner, setDecisionOwner] = useState('')
  const [decisionReason, setDecisionReason] = useState('')
  const [confirmCancel, setConfirmCancel] = useState(false)
  if (!meeting)
    return (
      <Dialog open onOpenChange={onClose} title="Meeting details" size="sm" fitContent>
        {loading ? (
          <Skeleton className="h-52" />
        ) : (
          <ErrorState
            title="Meeting could not load"
            error={error}
            action={
              <div className="flex flex-wrap justify-center gap-2">
                <Button variant="outline" onClick={onClose}>
                  Close
                </Button>
                <Button variant="outline" onClick={onRetry}>
                  Try again
                </Button>
              </div>
            }
          />
        )}
      </Dialog>
    )
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !saving) onClose()
      }}
      title={meeting.title}
      description={`${dateLabel(meeting.meeting_date)} · ${meeting.meeting_time} · ${meeting.branch_name}`}
      size="xl"
      dismissDisabled={saving}
      footer={
        <>
          <Button variant="outline" disabled={saving} onClick={onClose}>
            Close
          </Button>
          {canEdit ? (
            <Button variant="outline" disabled={saving} onClick={onEdit}>
              Edit meeting
            </Button>
          ) : null}
          {canUpdate && meeting.status === 'scheduled' ? (
            <Button variant="outline" disabled={saving} onClick={() => setConfirmCancel(true)}>
              Cancel meeting
            </Button>
          ) : null}
          {canUpdate && meeting.status === 'scheduled' ? (
            <Button disabled={saving} onClick={() => onUpdate({ status: 'completed' })}>
              Mark completed
            </Button>
          ) : null}
        </>
      }
    >
      <div className="space-y-4">
        {feedback ? (
          <Alert
            tone={feedback.tone}
            role={feedback.tone === 'danger' ? 'alert' : 'status'}
            title={feedback.title}
          >
            {feedback.message}
          </Alert>
        ) : null}
        <Card className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <StatusChip
              label={meeting.status.replaceAll('_', ' ')}
              tone={statusTone(meeting.status)}
            />
            <span className="text-body-sm text-text-secondary">
              {meeting.meeting_type.replaceAll('_', ' ')} · {meeting.attendee_count} attendees
            </span>
          </div>
          <p className="text-body-sm whitespace-pre-wrap">{meeting.agenda}</p>
          {meeting.expected_outcome ? (
            <p className="text-body-sm text-text-secondary">
              <strong>Expected outcome:</strong> {meeting.expected_outcome}
            </p>
          ) : null}
          {meeting.campaign_name ? (
            <p className="text-body-sm text-text-secondary">Campaign: {meeting.campaign_name}</p>
          ) : (
            <p className="text-body-sm text-text-secondary">
              Standalone meeting · decisions are recorded against this meeting.
            </p>
          )}
          {meeting.attendees?.length ? (
            <p className="text-body-sm text-text-secondary">
              Attendees: {meeting.attendees.map((person) => person.full_name).join(', ')}
            </p>
          ) : null}
        </Card>
        <FormSection className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-h3 font-semibold">Open actions</h3>
              <p className="text-body-sm text-text-secondary">
                Owners and due dates remain in the meeting’s activity history.
              </p>
            </div>
            {canUpdate ? (
              <Button
                size="sm"
                variant={showActionForm ? 'outline' : 'primary'}
                disabled={saving}
                leadingIcon={<Plus className="size-4" />}
                onClick={() => setShowActionForm((value) => !value)}
              >
                {showActionForm ? 'Close action form' : 'Add action'}
              </Button>
            ) : null}
          </div>
          {showActionForm ? (
            <form
              className="rounded-control border-border-subtle bg-surface space-y-3 border p-3"
              onSubmit={async (event) => {
                event.preventDefault()
                if (!actionTitle.trim()) return
                try {
                  await onCreateAction({
                    title: actionTitle.trim(),
                    owner_id: actionOwner ? Number(actionOwner) : null,
                    due_date: actionDue || null,
                    priority: 'medium',
                  })
                  setActionTitle('')
                  setActionOwner('')
                  setActionDue('')
                  setShowActionForm(false)
                } catch {
                  // The parent keeps the form open and displays the mutation error.
                }
              }}
            >
              <FormControl id="meeting-action-title" label="Action">
                <TextInput
                  value={actionTitle}
                  onChange={(event) => setActionTitle(event.target.value)}
                  required
                  placeholder="Describe the next step"
                />
              </FormControl>
              <div className="phone:grid-cols-2 grid gap-3">
                <FormControl id="meeting-action-owner" label="Owner">
                  <DropdownSelect
                    value={actionOwner}
                    options={[
                      { value: '', label: 'Unassigned' },
                      ...staff.map((person) => ({
                        value: String(person.employee_id),
                        label: person.name,
                      })),
                    ]}
                    onChange={setActionOwner}
                  />
                </FormControl>
                <FormControl id="meeting-action-due" label="Due date">
                  <DatePickerField
                    id="meeting-action-due"
                    value={actionDue}
                    onValueChange={setActionDue}
                    clearable
                  />
                </FormControl>
              </div>
              <div className="flex justify-end">
                <Button
                  type="submit"
                  size="sm"
                  disabled={!actionTitle.trim() || saving}
                  isLoading={saving}
                >
                  Add action
                </Button>
              </div>
            </form>
          ) : null}
          {meeting.actions?.length ? (
            <div className="divide-border-subtle divide-y">
              {meeting.actions.map((action) => (
                <article
                  key={action.id}
                  className="tablet:flex-row tablet:items-center tablet:justify-between flex min-w-0 flex-col gap-3 py-3"
                >
                  <div className="tablet:flex-1 w-full min-w-0">
                    <p className="font-semibold break-words">{action.title}</p>
                    <p className="text-body-sm text-text-secondary">
                      {action.owner_name || 'Unassigned'} · Due {dateLabel(action.due_date)}
                    </p>
                  </div>
                  <div className="tablet:w-auto tablet:justify-end flex w-full flex-wrap items-center justify-between gap-2">
                    <StatusChip
                      label={action.status.replaceAll('_', ' ')}
                      tone={statusTone(action.status)}
                    />
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={!canUpdate || action.status === 'done' || saving}
                      leadingIcon={<Check className="size-4" />}
                      onClick={() =>
                        void onUpdateAction(action.id, { status: 'done' }).catch(() => undefined)
                      }
                    >
                      Complete
                    </Button>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <p className="text-body-sm text-text-muted">No actions recorded.</p>
          )}
        </FormSection>
        <FormSection className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-h3 font-semibold">Decisions</h3>
              <p className="text-body-sm text-text-secondary">
                Record the decision and its owner, even for standalone meetings.
              </p>
            </div>
            {canUpdate ? (
              <Button
                size="sm"
                variant="outline"
                disabled={saving}
                onClick={() => setShowDecisionForm((value) => !value)}
              >
                {showDecisionForm ? 'Close decision form' : 'Record decision'}
              </Button>
            ) : null}
          </div>
          {showDecisionForm ? (
            <form
              className="rounded-control border-border-subtle bg-surface space-y-3 border p-3"
              onSubmit={async (event) => {
                event.preventDefault()
                if (!decisionText.trim()) return
                try {
                  await onCreateDecision({
                    decision: decisionText.trim(),
                    owner: decisionOwner.trim(),
                    reason: decisionReason.trim(),
                    decision_date: localDate(),
                  })
                  setDecisionText('')
                  setDecisionOwner('')
                  setDecisionReason('')
                  setShowDecisionForm(false)
                } catch {
                  // The parent keeps the form open and displays the mutation error.
                }
              }}
            >
              <FormControl id="meeting-decision" label="Decision" required>
                <TextArea
                  rows={2}
                  value={decisionText}
                  onChange={(event) => setDecisionText(event.target.value)}
                  placeholder="What was decided?"
                />
              </FormControl>
              <div className="phone:grid-cols-2 grid gap-3">
                <FormControl id="meeting-decision-owner" label="Owner">
                  <TextInput
                    value={decisionOwner}
                    onChange={(event) => setDecisionOwner(event.target.value)}
                    placeholder="Responsible person or team"
                  />
                </FormControl>
                <FormControl id="meeting-decision-reason" label="Reason or context">
                  <TextInput
                    value={decisionReason}
                    onChange={(event) => setDecisionReason(event.target.value)}
                    placeholder="Why this decision was made"
                  />
                </FormControl>
              </div>
              <div className="flex justify-end">
                <Button
                  type="submit"
                  size="sm"
                  disabled={!decisionText.trim() || saving}
                  isLoading={saving}
                >
                  Save decision
                </Button>
              </div>
            </form>
          ) : null}
          {meeting.decisions?.length ? (
            meeting.decisions.map((decision) => (
              <article key={decision.id} className="rounded-control bg-surface p-3">
                <p className="font-semibold">{decision.decision}</p>
                <p className="text-body-sm text-text-secondary">
                  {dateLabel(decision.decision_date)}
                  {decision.owner ? ` · Owner: ${decision.owner}` : ''}
                </p>
                {decision.reason ? (
                  <p className="text-body-sm text-text-secondary mt-1">{decision.reason}</p>
                ) : null}
              </article>
            ))
          ) : (
            <p className="text-body-sm text-text-muted">No decisions recorded.</p>
          )}
        </FormSection>
        <FormSection className="space-y-3">
          <h3 className="text-h3 font-semibold">Meeting & action history</h3>
          {meeting.history?.length ? (
            <ol className="border-border-subtle space-y-3 border-l pl-4">
              {[...meeting.history].reverse().map((event) => (
                <li key={event.id} className="text-body-sm">
                  <p className="font-semibold capitalize">
                    {event.event_type.replaceAll('_', ' ')}
                  </p>
                  <p className="text-text-secondary">
                    {event.actor_name} ·{' '}
                    {new Intl.DateTimeFormat('en-NG', {
                      dateStyle: 'medium',
                      timeStyle: 'short',
                    }).format(new Date(event.created_at))}
                  </p>
                </li>
              ))}
            </ol>
          ) : (
            <p className="text-body-sm text-text-muted">No history recorded yet.</p>
          )}
        </FormSection>
      </div>
      {confirmCancel ? (
        <Dialog
          open
          onOpenChange={(open) => {
            if (!open) setConfirmCancel(false)
          }}
          title="Cancel this meeting?"
          description="Attendees will be notified. The meeting and its history will be retained."
          size="sm"
          fitContent
          compactOnMobile
          footer={
            <>
              <Button variant="outline" onClick={() => setConfirmCancel(false)}>
                Keep meeting
              </Button>
              <Button
                variant="danger"
                onClick={() => {
                  setConfirmCancel(false)
                  onUpdate({ status: 'cancelled' })
                }}
              >
                Cancel meeting
              </Button>
            </>
          }
        >
          <p className="text-body-sm text-text-secondary">
            This does not delete the meeting, actions, or decisions.
          </p>
        </Dialog>
      ) : null}
    </Dialog>
  )
}

export function MarketingMeetingsPage() {
  const search = useSearch({
    from: '/_protected/marketing/marketing-meetings',
  }) as MarketingMeetingsSearch
  const navigate = useNavigate({ from: '/marketing/marketing-meetings' })
  const session = useQuery(authSessionQueryOptions())
  const client = useQueryClient()
  const userId = session.data?.user.id ?? 0
  const filters = {
    status: search.view === 'meetings' ? search.status : 'all',
    branchId: search.branchId,
    search: search.search,
  }
  const query = useQuery({ ...marketingMeetingsQueries.list(userId, filters), enabled: userId > 0 })
  const hasActiveFilters = Boolean(
    search.search.trim() ||
    search.branchId !== 'all' ||
    (search.view === 'meetings' && search.status !== 'all' && search.status !== 'upcoming'),
  )
  const currentViewIsEmpty = query.data
    ? search.view === 'meetings'
      ? query.data.meetings.length === 0
      : search.view === 'actions'
        ? query.data.open_actions.length === 0
        : query.data.decision_register.length === 0
    : false
  const detail = useQuery({
    ...marketingMeetingsQueries.detail(userId, search.meeting),
    enabled: userId > 0 && search.meeting > 0,
  })
  const [createOpen, setCreateOpen] = useState(false)
  const [editOpen, setEditOpen] = useState(false)
  const [detailFeedback, setDetailFeedback] = useState<{
    tone: 'success' | 'danger'
    title: string
    message: string
  } | null>(null)
  const canCreate = Boolean(
    session.data &&
    (hasPermission(session.data.permissions, 'meetings', 'create') ||
      hasPermission(session.data.permissions, 'marketing_campaigns', 'create')),
  )
  const canUpdate = Boolean(
    session.data &&
    (hasPermission(session.data.permissions, 'meetings', 'update') ||
      hasPermission(session.data.permissions, 'marketing_campaigns', 'update')),
  )
  const createMeeting = useMutation({
    mutationFn: (input: Record<string, unknown>) => marketingMeetingsApi.create(input),
    onSuccess: async (meeting) => {
      setCreateOpen(false)
      await client.invalidateQueries({ queryKey: marketingMeetingsKeys.all })
      void navigate({
        search: (previous: MarketingMeetingsSearch) => ({ ...previous, meeting: meeting.id }),
      })
    },
  })
  const updateMeeting = useMutation({
    mutationFn: (input: Record<string, unknown>) =>
      marketingMeetingsApi.update(search.meeting, input),
    onMutate: () => setDetailFeedback(null),
    onSuccess: async (_, input) => {
      setDetailFeedback({
        tone: 'success',
        title: 'Meeting updated',
        message:
          input.status === 'completed'
            ? 'The meeting was marked complete.'
            : input.status === 'cancelled'
              ? 'The meeting was cancelled.'
              : 'Meeting details were updated.',
      })
      await client.invalidateQueries({ queryKey: marketingMeetingsKeys.all })
      await client.invalidateQueries({
        queryKey: marketingMeetingsKeys.detail(userId, search.meeting),
      })
    },
    onError: (error) =>
      setDetailFeedback({
        tone: 'danger',
        title: 'Meeting update failed',
        message: presentError(error, 'form-submit').message,
      }),
  })
  const editMeeting = useMutation({
    mutationFn: (input: Record<string, unknown>) =>
      marketingMeetingsApi.update(search.meeting, input),
    onMutate: () => setDetailFeedback(null),
    onSuccess: async () => {
      setEditOpen(false)
      setDetailFeedback({
        tone: 'success',
        title: 'Meeting details saved',
        message: 'The updated meeting details are now available to attendees.',
      })
      await client.invalidateQueries({ queryKey: marketingMeetingsKeys.all })
      await client.invalidateQueries({
        queryKey: marketingMeetingsKeys.detail(userId, search.meeting),
      })
    },
    onError: () => undefined,
  })
  const createAction = useMutation({
    mutationFn: (input: Record<string, unknown>) =>
      marketingMeetingsApi.createAction(search.meeting, input),
    onMutate: () => setDetailFeedback(null),
    onSuccess: async () => {
      setDetailFeedback({
        tone: 'success',
        title: 'Action added',
        message: 'The action was added to this meeting.',
      })
      await client.invalidateQueries({ queryKey: marketingMeetingsKeys.all })
      await client.invalidateQueries({
        queryKey: marketingMeetingsKeys.detail(userId, search.meeting),
      })
    },
    onError: (error) =>
      setDetailFeedback({
        tone: 'danger',
        title: 'Action was not added',
        message: presentError(error, 'form-submit').message,
      }),
  })
  const updateAction = useMutation({
    mutationFn: ({ id, input }: { id: number; input: Record<string, unknown> }) =>
      marketingMeetingsApi.updateAction(id, input),
    onMutate: () => setDetailFeedback(null),
    onSuccess: async (_, variables) => {
      setDetailFeedback({
        tone: 'success',
        title: variables.input.status === 'done' ? 'Action completed' : 'Action updated',
        message:
          variables.input.status === 'done'
            ? 'The action was marked complete.'
            : 'The action details were updated.',
      })
      await client.invalidateQueries({ queryKey: marketingMeetingsKeys.all })
      await client.invalidateQueries({
        queryKey: marketingMeetingsKeys.detail(userId, search.meeting),
      })
    },
    onError: (error) =>
      setDetailFeedback({
        tone: 'danger',
        title: 'Action update failed',
        message: presentError(error, 'form-submit').message,
      }),
  })
  const createDecision = useMutation({
    mutationFn: (input: Record<string, unknown>) =>
      marketingMeetingsApi.createDecision(search.meeting, input),
    onMutate: () => setDetailFeedback(null),
    onSuccess: async () => {
      setDetailFeedback({
        tone: 'success',
        title: 'Decision recorded',
        message: 'The decision was added to this meeting.',
      })
      await client.invalidateQueries({ queryKey: marketingMeetingsKeys.all })
      await client.invalidateQueries({
        queryKey: marketingMeetingsKeys.detail(userId, search.meeting),
      })
    },
    onError: (error) =>
      setDetailFeedback({
        tone: 'danger',
        title: 'Decision was not saved',
        message: presentError(error, 'form-submit').message,
      }),
  })
  function updateSearch(partial: Partial<MarketingMeetingsSearch>) {
    void navigate({ search: (previous: MarketingMeetingsSearch) => ({ ...previous, ...partial }) })
  }
  const selectedMeeting: MarketingMeeting | undefined = detail.data
  return (
    <PageLayout
      title="Meetings & decisions"
      subtitle="Marketing meetings, owned actions, and recorded decisions"
      leading={<CalendarDays className="size-[18px]" />}
      actionsInline
      actions={
        canCreate ? (
          <Button
            aria-label="Schedule meeting"
            size="sm"
            leadingIcon={<Plus className="size-4" />}
            onClick={() => setCreateOpen(true)}
          >
            <ResponsivePageActionLabel full="Schedule meeting" compact="Schedule" />
          </Button>
        ) : null
      }
    >
      <div className="space-y-5">
        <div className="wide:grid-cols-4 grid grid-cols-2 gap-3">
          {[
            ['Upcoming', query.data?.kpis.upcoming_meetings],
            ['Meetings', query.data?.kpis.total_meetings],
            ['Open actions', query.data?.kpis.open_action_items],
            ['Decisions', query.data?.kpis.decisions_recorded],
          ].map(([label, value]) => (
            <Card key={String(label)} className="space-y-1">
              <p className="text-caption text-text-secondary">{label}</p>
              <p className="text-h2 font-semibold">{query.isLoading ? '—' : (value ?? 0)}</p>
            </Card>
          ))}
        </div>
        <Card className="space-y-4">
          <div
            className="bg-surface-muted rounded-control grid grid-cols-3 gap-1 p-1"
            role="tablist"
            aria-label="Meeting workspace"
          >
            {[
              ['meetings', 'Meetings', 'Meetings'],
              ['actions', 'Open actions', 'Actions'],
              ['decisions', 'Decision register', 'Decisions'],
            ].map(([value, label]) => (
              <button
                key={value}
                type="button"
                role="tab"
                aria-label={label}
                aria-selected={search.view === value}
                className={`rounded-control text-caption phone:text-body-sm min-h-10 min-w-0 px-2 text-center leading-tight font-semibold transition-colors ${search.view === value ? 'bg-surface text-primary shadow-elevation-sm' : 'text-text-secondary hover:bg-surface/70'}`}
                onClick={() => updateSearch({ view: value as MarketingMeetingsSearch['view'] })}
              >
                {label === 'Open actions' ? (
                  <>
                    <span className="phone:hidden">Actions</span>
                    <span className="phone:inline hidden">Open actions</span>
                  </>
                ) : label === 'Decision register' ? (
                  <>
                    <span className="phone:hidden">Decisions</span>
                    <span className="phone:inline hidden">Decision register</span>
                  </>
                ) : (
                  label
                )}
              </button>
            ))}
          </div>
          <div className="tablet:grid-cols-[minmax(0,1fr)_14rem_12rem] grid gap-3">
            <FormControl id="meeting-search" label="Search">
              <TextInput
                value={search.search}
                onChange={(event) => updateSearch({ search: event.target.value })}
                placeholder="Meeting, agenda, campaign, or action"
              />
            </FormControl>
            <FormControl id="meeting-branch-filter" label="Owning branch">
              <DropdownSelect
                value={search.branchId}
                options={[
                  { value: 'all', label: 'All accessible branches' },
                  ...(query.data?.branches ?? []).map((branch) => ({
                    value: String(branch.id),
                    label: branch.name,
                  })),
                ]}
                onChange={(value) => updateSearch({ branchId: value })}
              />
            </FormControl>
            {search.view === 'meetings' ? (
              <FormControl id="meeting-status-filter" label="Meeting status">
                <DropdownSelect
                  value={search.status}
                  options={meetingStatusOptions}
                  onChange={(value) => updateSearch({ status: value })}
                />
              </FormControl>
            ) : null}
          </div>
        </Card>
        {query.isLoading ? (
          <div className="space-y-3">
            <Skeleton className="h-40" />
            <Skeleton className="h-40" />
          </div>
        ) : query.isError ? (
          <ErrorState
            title="Marketing meetings could not load"
            error={query.error}
            action={
              <Button variant="outline" onClick={() => void query.refetch()}>
                Try again
              </Button>
            }
          />
        ) : search.view === 'meetings' ? (
          query.data?.meetings.length ? (
            <div className="space-y-3">
              {query.data.meetings.map((meeting) => (
                <Card key={meeting.id} className="tablet:p-5 space-y-4 p-4">
                  <div className="flex min-w-0 items-start justify-between gap-3">
                    <div className="flex min-w-0 items-start gap-3">
                      <span className="bg-primary-subtle text-primary rounded-control phone:flex hidden size-10 shrink-0 items-center justify-center">
                        <CalendarDays className="size-5" aria-hidden="true" />
                      </span>
                      <div className="min-w-0 space-y-1">
                        <p className="text-caption text-text-muted font-semibold tracking-wide uppercase">
                          {meeting.meeting_type.replaceAll('_', ' ')}
                        </p>
                        <h2 className="text-h3 min-w-0 font-semibold break-words">
                          {meeting.title}
                        </h2>
                      </div>
                    </div>
                    <StatusChip
                      label={meeting.status.replaceAll('_', ' ')}
                      tone={statusTone(meeting.status)}
                    />
                  </div>
                  <dl className="rounded-control bg-surface-muted phone:grid-cols-2 wide:grid-cols-4 grid gap-x-5 gap-y-3 p-3">
                    <div className="min-w-0">
                      <dt className="text-caption text-text-muted">Date & time</dt>
                      <dd className="text-body-sm font-semibold break-words">
                        {dateLabel(meeting.meeting_date)} · {meeting.meeting_time}
                      </dd>
                      <dd className="text-caption text-text-secondary">
                        {meeting.duration_minutes} minutes
                      </dd>
                    </div>
                    <div className="min-w-0">
                      <dt className="text-caption text-text-muted">Owning branch</dt>
                      <dd className="text-body-sm font-semibold break-words">
                        {meeting.branch_name || 'Company-wide'}
                      </dd>
                      <dd className="text-caption text-text-secondary break-words">
                        {meeting.campaign_name || 'Standalone meeting'}
                      </dd>
                    </div>
                    <div className="min-w-0">
                      <dt className="text-caption text-text-muted">Attendees</dt>
                      <dd className="text-body-sm font-semibold">{meeting.attendee_count}</dd>
                    </div>
                    <div className="min-w-0">
                      <dt className="text-caption text-text-muted">Follow-up</dt>
                      <dd className="text-body-sm font-semibold">
                        {meeting.open_action_count} open actions · {meeting.decision_count}{' '}
                        decisions
                      </dd>
                    </div>
                  </dl>
                  {meeting.expected_outcome ? (
                    <p className="text-body-sm text-text-secondary break-words">
                      <span className="font-semibold">Expected outcome:</span>{' '}
                      {meeting.expected_outcome}
                    </p>
                  ) : null}
                  <div className="border-border-subtle flex justify-end border-t pt-3">
                    <Button
                      variant="outline"
                      className="phone:w-auto w-full"
                      onClick={() => updateSearch({ meeting: meeting.id })}
                    >
                      Open meeting
                    </Button>
                  </div>
                </Card>
              ))}
            </div>
          ) : (
            <Card>
              <EmptyState
                icon={<CalendarDays className="size-6" />}
                title={
                  hasActiveFilters
                    ? 'No meetings match these filters'
                    : search.status === 'upcoming'
                      ? 'No upcoming meetings'
                      : 'No meetings yet'
                }
                description={
                  hasActiveFilters
                    ? 'Try adjusting your search, branch, or status filters.'
                    : search.status === 'upcoming'
                      ? 'Schedule a branch-owned meeting or switch to all statuses to review the history.'
                      : 'Schedule a branch-owned meeting to start a meeting history.'
                }
                action={
                  canCreate ? (
                    <Button onClick={() => setCreateOpen(true)}>Schedule meeting</Button>
                  ) : undefined
                }
              />
            </Card>
          )
        ) : search.view === 'actions' ? (
          query.data?.open_actions.length ? (
            <Card className="divide-border-subtle divide-y">
              {query.data.open_actions.map((action) => (
                <ActionRow
                  key={action.id}
                  action={action}
                  canUpdate={canUpdate}
                  onOpen={() => updateSearch({ meeting: action.meeting_id })}
                  onComplete={() =>
                    updateAction.mutate({ id: action.id, input: { status: 'done' } })
                  }
                />
              ))}
            </Card>
          ) : (
            <Card>
              <EmptyState
                icon={<ClipboardList className="size-6" />}
                title={hasActiveFilters ? 'No actions match these filters' : 'No open actions'}
                description={
                  hasActiveFilters
                    ? 'Try adjusting your search or branch filters.'
                    : 'Meeting follow-ups will appear here with an owner and due date when assigned.'
                }
              />
            </Card>
          )
        ) : query.data?.decision_register.length ? (
          <Card className="divide-border-subtle divide-y">
            {query.data.decision_register.map((decision) => (
              <DecisionRow
                key={decision.id}
                decision={decision}
                onOpen={() => decision.meeting_id && updateSearch({ meeting: decision.meeting_id })}
              />
            ))}
          </Card>
        ) : (
          <Card>
            <EmptyState
              icon={<Check className="size-6" />}
              title={
                hasActiveFilters ? 'No decisions match these filters' : 'No decisions recorded'
              }
              description={
                hasActiveFilters
                  ? 'Try adjusting your search or branch filters.'
                  : 'Decisions captured in Marketing meetings will appear in this register.'
              }
            />
          </Card>
        )}
      </div>
      {createOpen && query.data ? (
        <MeetingFormDialog
          key="create-meeting"
          data={query.data}
          onClose={() => setCreateOpen(false)}
          onSave={(input) => createMeeting.mutate(input)}
          saving={createMeeting.isPending}
          error={
            createMeeting.isError ? presentError(createMeeting.error, 'form-submit').message : ''
          }
        />
      ) : null}
      {search.meeting > 0 && editOpen && selectedMeeting && query.data ? (
        <MeetingFormDialog
          key={`edit-meeting-${selectedMeeting.id}`}
          data={query.data}
          meeting={selectedMeeting}
          onClose={() => setEditOpen(false)}
          onSave={(input) => editMeeting.mutate(input)}
          saving={editMeeting.isPending}
          error={editMeeting.isError ? presentError(editMeeting.error, 'form-submit').message : ''}
        />
      ) : search.meeting > 0 ? (
        <MeetingDetailDialog
          meeting={selectedMeeting}
          staff={query.data?.staff ?? []}
          canUpdate={canUpdate}
          canEdit={Boolean(canUpdate && query.data)}
          loading={detail.isLoading}
          feedback={detailFeedback}
          onEdit={() => {
            setDetailFeedback(null)
            setEditOpen(true)
          }}
          onRetry={() => void detail.refetch()}
          onClose={() => {
            setEditOpen(false)
            setDetailFeedback(null)
            updateSearch({ meeting: 0 })
          }}
          onUpdate={(input) => updateMeeting.mutate(input)}
          onCreateAction={(input) => createAction.mutateAsync(input)}
          onUpdateAction={(id, input) => updateAction.mutateAsync({ id, input })}
          onCreateDecision={(input) => createDecision.mutateAsync(input)}
          saving={
            detail.isLoading ||
            updateMeeting.isPending ||
            createAction.isPending ||
            updateAction.isPending ||
            createDecision.isPending
          }
          error={detail.isError ? detail.error : undefined}
        />
      ) : null}
      {currentViewIsEmpty && hasActiveFilters ? (
        <Button
          variant="ghost"
          onClick={() => updateSearch({ status: 'upcoming', search: '', branchId: 'all' })}
        >
          Clear filters
        </Button>
      ) : null}
    </PageLayout>
  )
}

function ActionRow({
  action,
  canUpdate,
  onOpen,
  onComplete,
}: {
  action: MeetingAction
  canUpdate: boolean
  onOpen: () => void
  onComplete: () => void
}) {
  return (
    <article className="flex min-w-0 flex-wrap items-center justify-between gap-3 p-4">
      <div className="min-w-0 flex-1">
        <button
          className="hover:text-primary focus-visible:shadow-focus-ring text-left font-semibold"
          onClick={onOpen}
        >
          {action.title}
        </button>
        <p className="text-body-sm text-text-secondary">
          {action.meeting_title} · {action.owner_name || 'Unassigned'} · Due{' '}
          {dateLabel(action.due_date)}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <StatusChip label={action.status.replaceAll('_', ' ')} tone={statusTone(action.status)} />
        {canUpdate ? (
          <Button
            size="sm"
            variant="outline"
            disabled={action.status === 'done'}
            onClick={onComplete}
          >
            Complete
          </Button>
        ) : null}
      </div>
    </article>
  )
}

function DecisionRow({ decision, onOpen }: { decision: MeetingDecision; onOpen: () => void }) {
  return (
    <article className="flex min-w-0 flex-wrap items-start justify-between gap-3 p-4">
      <div className="min-w-0 flex-1 space-y-1">
        <p className="font-semibold break-words">{decision.decision}</p>
        <p className="text-body-sm text-text-secondary">
          {dateLabel(decision.decision_date)}
          {decision.meeting_title ? ` · ${decision.meeting_title}` : ''}
          {decision.campaign_name ? ` · ${decision.campaign_name}` : ' · Standalone'}
        </p>
        {decision.reason ? <p className="text-body-sm text-text-muted">{decision.reason}</p> : null}
      </div>
      {decision.meeting_id ? (
        <Button size="sm" variant="outline" onClick={onOpen}>
          Open meeting
        </Button>
      ) : null}
    </article>
  )
}
