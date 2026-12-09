import { useEffect, useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { CalendarDays, ChevronLeft, ChevronRight, Plus } from 'lucide-react'

import { authSessionQueryOptions, hasPermission } from '@/shared/auth/session'
import { presentError } from '@/shared/errors'
import { Alert } from '@/shared/ui/alert'
import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'
import { CreationFlowActions, CreationFlowStepper } from '@/shared/ui/creation-flow'
import { DatePickerField } from '@/shared/ui/date-picker-field'
import { Dialog } from '@/shared/ui/dialog'
import { DropdownSelect } from '@/shared/ui/dropdown-select'
import { EmptyState, ErrorState, SectionErrorState, Skeleton } from '@/shared/ui/feedback-states'
import { FormControl, TextArea, TextInput } from '@/shared/ui/form-control'
import { FormSection } from '@/shared/ui/form-section'
import { PageLayout } from '@/shared/ui/page-layout'
import { ResponsivePageActionLabel } from '@/shared/ui/page-header'
import { TimePickerField } from '@/shared/ui/time-picker-field'
import { StatusChip, type StatusTone } from '@/shared/ui/status-chip'

import type { ContentCalendarItemDto } from '../features/content/content.api'
import { marketingContentApi } from '../features/content/content.api'
import {
  localDateFromIso,
  localDateTimeToIso,
  localTimeFromIso,
} from '../features/content/content-date-time'
import {
  marketingContentQueryKeys,
  marketingContentQueries,
} from '../features/content/content.queries'
import type { MarketingCalendarSearch } from '../features/content/content.search'

const calendarBriefSteps = [
  {
    id: 'brief',
    label: 'Content brief',
    compactLabel: 'Brief',
    detail: 'Set the title, format, channel, and owner context.',
  },
  {
    id: 'schedule',
    label: 'Schedule & notes',
    compactLabel: 'Schedule',
    detail: 'Add dates, copy direction, and approval notes.',
  },
] as const

function localDate(value: Date): string {
  return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, '0')}-${String(value.getDate()).padStart(2, '0')}`
}

function mondayOf(value: Date): Date {
  const date = new Date(value.getFullYear(), value.getMonth(), value.getDate())
  date.setDate(date.getDate() - ((date.getDay() + 6) % 7))
  return date
}

function dateFromKey(value: string): Date {
  const [year, month, day] = value.split('-').map(Number)
  return new Date(year, month - 1, day)
}

function label(value: string) {
  return value.replaceAll('_', ' ').replace(/\b\w/g, (character) => character.toUpperCase())
}

function statusTone(status: string): StatusTone {
  if (status === 'published' || status === 'approved') return 'success'
  if (status === 'overdue') return 'danger'
  if (status === 'in_review' || status === 'scheduled') return 'warning'
  return 'neutral'
}

function scopeKey(permissions: Record<string, string[]>, employeeId: string) {
  const signature = Object.entries(permissions)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, value]) => `${key}:${[...value].sort().join(',')}`)
    .join('|')
  return `${employeeId}:${signature}`
}

function CalendarItemCard({
  item,
  onOpen,
  onRecordPublished,
  canUpdate,
}: {
  item: ContentCalendarItemDto
  onOpen: () => void
  onRecordPublished: () => void
  canUpdate: boolean
}) {
  const openable = item.source === 'calendar_item' && item.id !== null
  const content = (
    <>
      <div className="flex min-w-0 items-start justify-between gap-2">
        <p className="text-body-sm text-text-primary min-w-0 font-semibold break-words">
          {item.title}
        </p>
        <StatusChip
          dense
          label={label(item.effective_status)}
          tone={statusTone(item.effective_status)}
        />
      </div>
      <p className="text-caption text-text-secondary mt-2">
        {label(item.format)} · {label(item.platform)}
      </p>
      {item.owner_name ? (
        <p className="text-caption text-text-secondary mt-1">{item.owner_name}</p>
      ) : null}
      {item.campaign_name ? (
        <p className="text-caption text-nav-area-marketing mt-1 truncate">{item.campaign_name}</p>
      ) : null}
    </>
  )
  return (
    <article className="bg-surface border-border-subtle rounded-control w-full min-w-0 border p-3">
      {openable ? (
        <button
          type="button"
          onClick={onOpen}
          className="focus-visible:shadow-focus-ring w-full text-left"
        >
          {content}
        </button>
      ) : (
        content
      )}
      {!openable ? (
        <p className="text-caption text-text-muted mt-2">Managed in Content Studio</p>
      ) : null}
      {canUpdate && openable && ['approved', 'scheduled'].includes(item.status) ? (
        <div className="border-border-subtle mt-3 border-t pt-2">
          <Button size="sm" variant="outline" className="w-full" onClick={onRecordPublished}>
            Record as published
          </Button>
        </div>
      ) : null}
    </article>
  )
}

export function MarketingContentCalendarPage() {
  const search = useSearch({ from: '/_protected/marketing/calendar' }) as MarketingCalendarSearch
  const navigate = useNavigate({ from: '/marketing/calendar' })
  const session = useQuery(authSessionQueryOptions())
  const client = useQueryClient()
  const canCreate = hasPermission(session.data?.permissions ?? {}, 'content', 'create')
  const canUpdate = hasPermission(session.data?.permissions ?? {}, 'content', 'update')
  const userId = session.data?.user.id ?? 0
  const key = scopeKey(session.data?.permissions ?? {}, String(session.data?.employee.id ?? ''))
  const weekStart = search.weekStart || localDate(mondayOf(new Date()))
  const params = useMemo(
    () => ({
      week_start: weekStart,
      status: search.status === 'all' ? undefined : search.status,
      platform: search.platform === 'all' ? undefined : search.platform,
      search: search.q || undefined,
    }),
    [search.platform, search.q, search.status, weekStart],
  )
  const calendarQuery = useQuery({
    ...marketingContentQueries.calendar(userId, key, params),
    enabled: userId > 0,
  })
  const [dialogItem, setDialogItem] = useState<ContentCalendarItemDto | null>(null)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [dialogStep, setDialogStep] = useState(0)
  const [dialogMaxStep, setDialogMaxStep] = useState(0)
  const [titleError, setTitleError] = useState('')
  const [publishItem, setPublishItem] = useState<ContentCalendarItemDto | null>(null)
  const [draft, setDraft] = useState({
    title: '',
    format: 'graphic',
    platform: 'multiple',
    division: '',
    status: 'briefed',
    dueDate: '',
    scheduledDate: '',
    scheduledTime: '09:00',
    description: '',
    callToAction: '',
    approvalNotes: '',
  })
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'danger'; message: string } | null>(
    null,
  )
  const data = calendarQuery.data
  const formats = data?.metadata.formats ?? []
  const platforms = data?.metadata.platforms ?? []
  const divisions = data?.metadata.divisions ?? []
  const statusOptions = data?.metadata.statuses ?? []
  const weekLabel =
    data?.label ??
    `Week of ${new Intl.DateTimeFormat('en-NG', { day: 'numeric', month: 'short' }).format(dateFromKey(weekStart))}`

  function updateSearch(partial: Partial<MarketingCalendarSearch>) {
    void navigate({ search: (previous: MarketingCalendarSearch) => ({ ...previous, ...partial }) })
  }

  function moveWeek(days: number) {
    const start = dateFromKey(weekStart)
    start.setDate(start.getDate() + days)
    updateSearch({ weekStart: localDate(start) })
  }

  function openNew() {
    setDialogItem(null)
    setDialogStep(0)
    setDialogMaxStep(0)
    setTitleError('')
    setDraft({
      title: '',
      format: 'graphic',
      platform: 'multiple',
      division: '',
      status: 'briefed',
      dueDate: '',
      scheduledDate: '',
      scheduledTime: '09:00',
      description: '',
      callToAction: '',
      approvalNotes: '',
    })
    setFeedback(null)
    saveMutation.reset()
    setDialogOpen(true)
  }

  function openEdit(item: ContentCalendarItemDto) {
    if (item.source !== 'calendar_item' || item.id === null) return
    setDialogItem(item)
    setDialogStep(0)
    setDialogMaxStep(0)
    setTitleError('')
    setDraft({
      title: item.title,
      format: item.format,
      platform: item.platform,
      division: item.division,
      status: item.status,
      dueDate: item.due_date ?? '',
      scheduledDate: localDateFromIso(item.scheduled_at),
      scheduledTime: localTimeFromIso(item.scheduled_at),
      description: item.description,
      callToAction: item.call_to_action,
      approvalNotes: item.approval_notes,
    })
    setFeedback(null)
    saveMutation.reset()
    setDialogOpen(true)
  }

  const invalidateCalendar = () =>
    client.invalidateQueries({
      queryKey: [...marketingContentQueryKeys.scoped(userId, key), 'calendar'],
    })
  const saveMutation = useMutation({
    mutationFn: async () => {
      const scheduledAt = localDateTimeToIso(draft.scheduledDate, draft.scheduledTime)
      const payload = {
        title: draft.title.trim(),
        format: draft.format,
        platform: draft.platform,
        division: draft.division,
        status: draft.status,
        due_date: draft.dueDate || null,
        scheduled_at: scheduledAt,
        description: draft.description,
        call_to_action: draft.callToAction,
        approval_notes: draft.approvalNotes,
      }
      return dialogItem?.id
        ? marketingContentApi.updateBrief(dialogItem.id, payload)
        : marketingContentApi.createBrief(payload)
    },
    onSuccess: async () => {
      setDialogOpen(false)
      setDialogItem(null)
      setDialogStep(0)
      setDialogMaxStep(0)
      setTitleError('')
      setFeedback({
        tone: 'success',
        message: dialogItem ? 'Calendar item updated.' : 'Calendar item created.',
      })
      await invalidateCalendar()
    },
  })

  function validateTitle() {
    const error = draft.title.trim() ? '' : 'Enter a title for this content brief.'
    setTitleError(error)
    if (error) document.getElementById('brief-title')?.focus()
    return !error
  }

  function submitBrief() {
    if (!validateTitle()) {
      setDialogStep(0)
      return
    }
    setFeedback(null)
    saveMutation.mutate()
  }

  useEffect(() => {
    if (!dialogOpen) return
    document.getElementById(dialogStep === 0 ? 'brief-title' : 'brief-due')?.focus()
  }, [dialogOpen, dialogStep])
  const publishMutation = useMutation({
    mutationFn: (item: ContentCalendarItemDto) =>
      marketingContentApi.publishBrief(item.id as number, {
        published_at: new Date().toISOString(),
        body: item.description,
        excerpt: item.call_to_action,
      }),
    onSuccess: async () => {
      setPublishItem(null)
      setFeedback({
        tone: 'success',
        message: 'A published content record is linked to this calendar item.',
      })
      await invalidateCalendar()
    },
  })

  const days = data?.days ?? []

  return (
    <PageLayout
      title="Content calendar"
      subtitle="Plan campaign content, review progress, and record published work."
      actionsInline
      leading={
        <span className="bg-nav-area-marketing-soft text-nav-area-marketing rounded-control flex size-10 items-center justify-center">
          <CalendarDays className="size-5" aria-hidden="true" />
        </span>
      }
      actions={
        canCreate ? (
          <Button
            onClick={openNew}
            size="sm"
            aria-label="New brief"
            className="max-[480px]:text-caption max-[480px]:min-h-9 max-[480px]:px-3 max-[361px]:size-9 max-[361px]:px-0"
            leadingIcon={<Plus className="size-4" aria-hidden="true" />}
          >
            <ResponsivePageActionLabel full="New brief" compact="New" />
          </Button>
        ) : undefined
      }
    >
      <div className="space-y-5">
        {feedback ? (
          <Alert tone={feedback.tone} role={feedback.tone === 'danger' ? 'alert' : 'status'}>
            {feedback.message}
          </Alert>
        ) : null}
        {calendarQuery.isError && data ? (
          <SectionErrorState
            error={calendarQuery.error}
            description="The calendar could not refresh. The last loaded week remains visible."
            onRetry={() => void calendarQuery.refetch()}
          />
        ) : null}
        <Card className="tablet:p-5 space-y-4 p-4" elevation="sm">
          <div className="bg-surface-muted border-border-subtle rounded-control flex min-w-0 flex-wrap items-center justify-between gap-3 border p-3">
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <div
                className="flex shrink-0 items-center gap-2"
                role="group"
                aria-label="Change calendar week"
              >
                <Button
                  variant="outline"
                  size="icon"
                  aria-label="Previous week"
                  onClick={() => moveWeek(-7)}
                >
                  <ChevronLeft className="size-4" aria-hidden="true" />
                </Button>
                <Button
                  variant="outline"
                  size="icon"
                  aria-label="Next week"
                  onClick={() => moveWeek(7)}
                >
                  <ChevronRight className="size-4" aria-hidden="true" />
                </Button>
              </div>
              <div className="min-w-0 px-1">
                <p className="text-caption text-text-secondary">Selected week</p>
                <h2 className="text-label text-text-primary font-semibold break-words">
                  {weekLabel}
                </h2>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {calendarQuery.isFetching && data ? (
                <span role="status" className="text-caption text-text-secondary">
                  Updating…
                </span>
              ) : null}
              <Button
                variant="outline"
                size="sm"
                onClick={() => updateSearch({ weekStart: localDate(mondayOf(new Date())) })}
              >
                This week
              </Button>
            </div>
          </div>
          <div className="tablet:grid-cols-[minmax(0,1fr)_minmax(16rem,0.8fr)] grid min-w-0 grid-cols-1 gap-3">
            <FormControl id="calendar-search" label="Search content">
              <TextInput
                value={search.q}
                onChange={(event) => updateSearch({ q: event.target.value })}
                placeholder="Title, campaign, owner"
              />
            </FormControl>
            <div className="phone:grid-cols-2 grid min-w-0 grid-cols-1 gap-3">
              <FormControl id="calendar-status" label="Status">
                <DropdownSelect
                  value={search.status}
                  options={[{ value: 'all', label: 'All statuses' }, ...statusOptions]}
                  onChange={(value) =>
                    updateSearch({ status: value as MarketingCalendarSearch['status'] })
                  }
                />
              </FormControl>
              <FormControl id="calendar-platform" label="Platform">
                <DropdownSelect
                  value={search.platform}
                  options={[{ value: 'all', label: 'All platforms' }, ...platforms]}
                  onChange={(value) => updateSearch({ platform: value })}
                />
              </FormControl>
            </div>
          </div>
          {data ? (
            <div className="border-border-subtle space-y-2 border-t pt-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-label text-text-primary font-semibold">Weekly overview</h3>
                {data.kpis.overdue ? (
                  <StatusChip dense label={`${data.kpis.overdue} overdue`} tone="danger" />
                ) : null}
              </div>
              <div className="tablet:grid-cols-4 grid min-w-0 grid-cols-2 gap-3">
                <Kpi label="Planned" value={data.kpis.total} />
                <Kpi label="In progress" value={data.kpis.in_progress} />
                <Kpi label="Scheduled" value={data.kpis.scheduled} />
                <Kpi label="Published" value={data.kpis.published} />
              </div>
            </div>
          ) : null}
        </Card>
        {calendarQuery.isLoading ? (
          <div className="tablet:grid-cols-2 wide:grid-cols-7 grid grid-cols-1 gap-3">
            {Array.from({ length: 7 }, (_, i) => (
              <Skeleton key={i} className="h-52" />
            ))}
          </div>
        ) : calendarQuery.isError ? (
          <ErrorState
            title="Content calendar could not load"
            error={calendarQuery.error}
            action={
              <Button variant="outline" onClick={() => void calendarQuery.refetch()}>
                Try again
              </Button>
            }
          />
        ) : !days.length || days.every((day) => day.items.length === 0) ? (
          <Card>
            <EmptyState
              title="No content planned for this week"
              description="Create a brief to give upcoming campaign content an owner, due date, and review status."
              action={canCreate ? <Button onClick={openNew}>Create a brief</Button> : undefined}
            />
          </Card>
        ) : (
          <div className="tablet:grid-cols-2 wide:grid-cols-7 grid min-w-0 grid-cols-1 gap-3">
            {days.map((day) => (
              <Card
                key={day.date}
                className={`min-w-0 space-y-3 p-3 ${day.is_today ? 'border-nav-area-marketing/40' : ''}`}
                elevation="sm"
              >
                <div className="border-border-subtle flex items-center justify-between gap-2 border-b pb-2">
                  <div>
                    <p className="text-caption text-text-secondary">{day.weekday}</p>
                    <p className="text-label text-text-primary font-semibold">
                      {new Intl.DateTimeFormat('en-NG', { day: 'numeric', month: 'short' }).format(
                        dateFromKey(day.date),
                      )}
                    </p>
                  </div>
                  {day.is_today ? <StatusChip dense label="Today" tone="info" /> : null}
                </div>
                <div className="space-y-2">
                  {day.items.map((item) => (
                    <CalendarItemCard
                      key={`${item.source}-${item.id ?? item.content_id}`}
                      item={item}
                      onOpen={() => openEdit(item)}
                      onRecordPublished={() => setPublishItem(item)}
                      canUpdate={canUpdate}
                    />
                  ))}
                </div>
                {canCreate ? (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="w-full"
                    onClick={() => {
                      openNew()
                      setDraft((current) => ({ ...current, dueDate: day.date }))
                    }}
                    leadingIcon={<Plus className="size-4" aria-hidden="true" />}
                  >
                    Add brief
                  </Button>
                ) : null}
              </Card>
            ))}
          </div>
        )}
        {data?.metadata ? (
          <p className="text-caption text-text-secondary">
            Published here records the approved content in Bomach OS; external social channels are
            not posted automatically.
          </p>
        ) : null}
      </div>

      <Dialog
        open={dialogOpen}
        onOpenChange={(open) => {
          if (saveMutation.isPending) return
          setDialogOpen(open)
          if (!open) {
            setDialogItem(null)
            setDialogStep(0)
            setDialogMaxStep(0)
            setTitleError('')
            saveMutation.reset()
          }
        }}
        title={dialogItem ? 'Edit content brief' : 'Create content brief'}
        description={`Step ${dialogStep + 1} of ${calendarBriefSteps.length} · ${calendarBriefSteps[dialogStep]?.label}.`}
        size="lg"
        fitContent
        closeOnBackdrop={false}
        dismissDisabled={saveMutation.isPending}
        footer={
          <CreationFlowActions>
            {dialogStep > 0 ? (
              <Button
                variant="outline"
                disabled={saveMutation.isPending}
                onClick={() => setDialogStep(0)}
              >
                Back
              </Button>
            ) : null}
            <Button
              variant="outline"
              disabled={saveMutation.isPending}
              onClick={() => {
                setDialogOpen(false)
                setDialogItem(null)
                setDialogStep(0)
                setDialogMaxStep(0)
                setTitleError('')
                saveMutation.reset()
              }}
            >
              Cancel
            </Button>
            {dialogStep === 0 ? (
              <Button
                disabled={saveMutation.isPending}
                onClick={() => {
                  if (!validateTitle()) return
                  setDialogMaxStep(1)
                  setDialogStep(1)
                }}
              >
                Continue
              </Button>
            ) : (
              <Button
                isLoading={saveMutation.isPending}
                disabled={(!canCreate && !dialogItem) || (!canUpdate && Boolean(dialogItem))}
                onClick={submitBrief}
              >
                {dialogItem ? 'Save changes' : 'Create brief'}
              </Button>
            )}
          </CreationFlowActions>
        }
      >
        <div className="space-y-4">
          {saveMutation.isError ? (
            <Alert
              tone="danger"
              role="alert"
              title={presentError(saveMutation.error, 'form-submit').title}
            >
              {presentError(saveMutation.error, 'form-submit').message} Your changes are still here.
            </Alert>
          ) : null}
          <CreationFlowStepper
            ariaLabel="Content brief setup"
            steps={calendarBriefSteps}
            currentStep={dialogStep}
            maxSelectableStep={dialogMaxStep}
            onStepSelect={(step) => {
              if (step > 0 && !validateTitle()) return
              setDialogStep(step)
            }}
            variant="horizontal"
            hideDetailBelow480
          />
          {dialogStep === 0 ? (
            <FormSection className="space-y-4">
              <FormControl id="brief-title" label="Title" required error={titleError || undefined}>
                <TextInput
                  value={draft.title}
                  onChange={(event) => {
                    setTitleError('')
                    setDraft((value) => ({ ...value, title: event.target.value }))
                  }}
                  maxLength={255}
                />
              </FormControl>
              <div className="tablet:grid-cols-2 grid min-w-0 grid-cols-1 gap-3">
                <FormControl id="brief-format" label="Format">
                  <DropdownSelect
                    value={draft.format}
                    options={formats}
                    onChange={(format) => setDraft((value) => ({ ...value, format }))}
                    searchable
                  />
                </FormControl>
                <FormControl id="brief-platform" label="Platform">
                  <DropdownSelect
                    value={draft.platform}
                    options={platforms}
                    onChange={(platform) => setDraft((value) => ({ ...value, platform }))}
                    searchable
                  />
                </FormControl>
                <FormControl id="brief-division" label="Division">
                  <DropdownSelect
                    value={draft.division}
                    options={[{ value: '', label: 'No division' }, ...divisions]}
                    onChange={(division) => setDraft((value) => ({ ...value, division }))}
                    searchable
                  />
                </FormControl>
                <FormControl id="brief-status" label="Workflow status">
                  <DropdownSelect
                    value={draft.status}
                    options={statusOptions.filter((item) => item.value !== 'overdue')}
                    onChange={(status) => setDraft((value) => ({ ...value, status }))}
                  />
                </FormControl>
              </div>
            </FormSection>
          ) : (
            <FormSection className="space-y-4">
              <div className="tablet:grid-cols-2 grid min-w-0 grid-cols-1 gap-3">
                <FormControl id="brief-due" label="Due date">
                  <DatePickerField
                    value={draft.dueDate}
                    onValueChange={(dueDate) => setDraft((value) => ({ ...value, dueDate }))}
                    clearable
                  />
                </FormControl>
                <FormControl id="brief-scheduled" label="Scheduled date">
                  <DatePickerField
                    value={draft.scheduledDate}
                    onValueChange={(scheduledDate) =>
                      setDraft((value) => ({ ...value, scheduledDate }))
                    }
                    clearable
                  />
                </FormControl>
                <FormControl id="brief-time" label="Scheduled time">
                  <TimePickerField
                    value={draft.scheduledTime}
                    onValueChange={(scheduledTime) =>
                      setDraft((value) => ({ ...value, scheduledTime }))
                    }
                  />
                </FormControl>
              </div>
              <FormControl id="brief-description" label="Description">
                <TextArea
                  rows={4}
                  value={draft.description}
                  onChange={(event) =>
                    setDraft((value) => ({ ...value, description: event.target.value }))
                  }
                />
              </FormControl>
              <FormControl id="brief-cta" label="Call to action">
                <TextInput
                  value={draft.callToAction}
                  onChange={(event) =>
                    setDraft((value) => ({ ...value, callToAction: event.target.value }))
                  }
                />
              </FormControl>
              <FormControl id="brief-approval" label="Approval notes">
                <TextArea
                  rows={3}
                  value={draft.approvalNotes}
                  onChange={(event) =>
                    setDraft((value) => ({ ...value, approvalNotes: event.target.value }))
                  }
                />
              </FormControl>
            </FormSection>
          )}
        </div>
      </Dialog>
      <Dialog
        open={Boolean(publishItem)}
        onOpenChange={(open) => {
          if (!publishMutation.isPending && !open) setPublishItem(null)
        }}
        title="Record content as published?"
        description="Bomach OS will create or update the linked content record and mark this calendar item published. This does not post to an external channel."
        size="sm"
        fitContent
        compactOnMobile
        dismissDisabled={publishMutation.isPending}
        footer={
          <div className="flex justify-end gap-2">
            <Button
              variant="outline"
              disabled={publishMutation.isPending}
              onClick={() => setPublishItem(null)}
            >
              Cancel
            </Button>
            <Button
              isLoading={publishMutation.isPending}
              onClick={() => publishItem && publishMutation.mutate(publishItem)}
            >
              Record as published
            </Button>
          </div>
        }
      >
        {publishMutation.isError ? (
          <Alert
            tone="danger"
            role="alert"
            title={presentError(publishMutation.error, 'form-submit').title}
          >
            {presentError(publishMutation.error, 'form-submit').message}
          </Alert>
        ) : null}
        <p className="text-body-sm text-text-secondary">{publishItem?.title}</p>
      </Dialog>
    </PageLayout>
  )
}

function Kpi({ label, value, detail }: { label: string; value: number; detail?: string }) {
  return (
    <div className="rounded-control border-border-subtle bg-surface min-w-0 border p-3">
      <p className="text-caption text-text-secondary">{label}</p>
      <p className="text-h3 text-text-primary mt-1 font-semibold tabular-nums">{value}</p>
      {detail ? <p className="text-caption text-danger mt-0.5">{detail}</p> : null}
    </div>
  )
}
