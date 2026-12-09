import { useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate, useSearch } from '@tanstack/react-router'
import {
  AlertTriangle,
  CalendarCheck2,
  Check,
  CircleAlert,
  Clock3,
  Flame,
  History,
  ListChecks,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Target,
} from 'lucide-react'

import { ApiError } from '@/shared/api/api-error'
import { authSessionQueryOptions, hasPermission } from '@/shared/auth/session'
import { Alert } from '@/shared/ui/alert'
import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'
import { DatePickerField } from '@/shared/ui/date-picker-field'
import { Dialog } from '@/shared/ui/dialog'
import { DropdownSelect, type DropdownSelectOption } from '@/shared/ui/dropdown-select'
import {
  EmptyState,
  ErrorState,
  SectionErrorState,
  Skeleton,
  SummaryUnavailable,
} from '@/shared/ui/feedback-states'
import { FormControl, TextArea, TextInput } from '@/shared/ui/form-control'
import { FormSection } from '@/shared/ui/form-section'
import { PageLayout } from '@/shared/ui/page-layout'
import { ResponsivePageActionLabel } from '@/shared/ui/page-header'
import { ProgressBar } from '@/shared/ui/progress-bar'
import { StatusChip } from '@/shared/ui/status-chip'

import {
  revenueExecutionApi,
  type ActionTransitionEvent,
  type DailyAction,
  type DailyActionTemplate,
  type TurnaroundAction,
} from '../features/revenue-execution/revenue-execution.api'
import {
  revenueExecutionQueryKeys,
  revenueExecutionQueries,
} from '../features/revenue-execution/revenue-execution.queries'
import type { DailyExecutionSearch } from '../features/revenue-execution/revenue-execution.search'
import { MarketingMetricCard } from '../shared/marketing-metric-card'

function localDate(date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

function dateLabel(value: string): string {
  const parsed = new Date(`${value.slice(0, 10)}T00:00:00`)
  return Number.isNaN(parsed.getTime())
    ? value
    : new Intl.DateTimeFormat('en-NG', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      }).format(parsed)
}

function timestampLabel(value: string): string {
  const parsed = new Date(value)
  return Number.isNaN(parsed.getTime())
    ? value
    : new Intl.DateTimeFormat('en-NG', {
        day: 'numeric',
        month: 'short',
        hour: 'numeric',
        minute: '2-digit',
      }).format(parsed)
}

function scopeKey(permissions: Record<string, string[]>, employeeId: string): string {
  const signature = Object.entries(permissions)
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([resource, actions]) => `${resource}:${[...actions].sort().join(',')}`)
    .join('|')
  return `${employeeId}:${signature}`
}

function selectedBranchId(
  branchValue: string,
  scope: {
    scope: 'company' | 'branches'
    branches: Array<{ id: number }>
    default_branch_id: number | null
  },
): number | null {
  if (branchValue === 'company' && scope.scope === 'company') return null
  const requested = Number(branchValue)
  if (Number.isInteger(requested) && scope.branches.some((branch) => branch.id === requested)) {
    return requested
  }
  return scope.default_branch_id
}

function errorIsNotFound(error: unknown): boolean {
  return error instanceof ApiError && error.status === 404
}

function actionTone(status: string): 'success' | 'warning' {
  return status === 'completed' ? 'success' : 'warning'
}

function historyLabel(event: ActionTransitionEvent): string {
  return event.transition === 'completed' ? 'Marked complete' : 'Reopened'
}

function ActionHistoryPanel({
  userId,
  scope,
  actionId,
}: {
  userId: number
  scope: string
  actionId: number
}) {
  const historyQuery = useQuery({
    queryKey: revenueExecutionQueryKeys.dailyHistory(userId, scope, actionId),
    queryFn: ({ signal }) => revenueExecutionApi.dailyActionHistory(actionId, signal),
    staleTime: 10_000,
  })

  if (historyQuery.isPending) {
    return <p className="text-caption text-text-secondary mt-3">Loading action history…</p>
  }
  if (historyQuery.isError) {
    return (
      <SectionErrorState
        className="mt-3"
        description="The action history could not be loaded."
        onRetry={() => void historyQuery.refetch()}
        error={historyQuery.error}
      />
    )
  }
  if (!historyQuery.data.length) {
    return <p className="text-caption text-text-secondary mt-3">No completion changes recorded.</p>
  }
  return (
    <ol className="border-border-subtle mt-3 space-y-3 border-l pl-4">
      {historyQuery.data.map((event) => (
        <li key={event.id} className="min-w-0">
          <p className="text-label text-text-primary font-semibold">
            {historyLabel(event)}{' '}
            <span className="text-text-secondary font-normal">
              by {event.actor_name || 'Former user'}
            </span>
          </p>
          <p className="text-caption text-text-secondary mt-0.5">
            {timestampLabel(event.happened_at)}
          </p>
          {event.note ? (
            <p className="text-body-sm text-text-secondary mt-1 break-words">{event.note}</p>
          ) : null}
        </li>
      ))}
    </ol>
  )
}

function DailyActionCard({
  action,
  staffOptions,
  roadmapOptions,
  canUpdate,
  canComplete,
  userId,
  scopeKeyValue,
  busy,
  onAssign,
  onLink,
  onTransition,
}: {
  action: DailyAction
  staffOptions: DropdownSelectOption[]
  roadmapOptions: DropdownSelectOption[]
  canUpdate: boolean
  canComplete: boolean
  userId: number
  scopeKeyValue: string
  busy: boolean
  onAssign: (ownerId: number | null) => void
  onLink: (turnaroundActionId: number | null) => void
  onTransition: (transition: 'completed' | 'reopened') => void
}) {
  const [showHistory, setShowHistory] = useState(false)
  const ownerOptions = [{ value: '', label: 'Unassigned' }, ...staffOptions]
  const actionRoadmapOptions = [{ value: '', label: 'No turnaround link' }, ...roadmapOptions]

  return (
    <Card className="tablet:p-5 min-w-0 space-y-4 p-4" elevation="sm">
      <div className="flex min-w-0 flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 flex-1 items-start gap-3">
          <span className="bg-primary-subtle text-primary rounded-control flex size-10 shrink-0 items-center justify-center">
            {action.status === 'completed' ? (
              <Check className="size-5" aria-hidden="true" />
            ) : (
              <ListChecks className="size-5" aria-hidden="true" />
            )}
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <h3 className="text-label text-text-primary min-w-0 font-semibold break-words">
                {action.title}
              </h3>
              <StatusChip
                dense
                label={action.status === 'completed' ? 'Completed' : 'Open'}
                tone={actionTone(action.status)}
              />
              <StatusChip
                dense
                label={action.severity}
                tone={
                  action.severity === 'critical'
                    ? 'danger'
                    : action.severity === 'success'
                      ? 'success'
                      : 'neutral'
                }
              />
            </div>
            {action.description ? (
              <p className="text-body-sm text-text-secondary mt-1 break-words whitespace-pre-line">
                {action.description}
              </p>
            ) : null}
            {action.completed_at ? (
              <p className="text-caption text-text-secondary mt-2">
                Completed {timestampLabel(action.completed_at)}
                {action.completed_by_name ? ` by ${action.completed_by_name}` : ''}
              </p>
            ) : null}
            {action.turnaround_action_title ? (
              <p className="text-caption text-text-secondary mt-2 flex flex-wrap items-center gap-1.5">
                <Target className="text-primary size-3.5" aria-hidden="true" />
                Supports:{' '}
                <span className="text-text-primary font-medium">
                  {action.turnaround_action_title}
                </span>
              </p>
            ) : null}
          </div>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {canComplete ? (
            action.status === 'completed' ? (
              <Button
                size="sm"
                variant="outline"
                disabled={busy}
                onClick={() => onTransition('reopened')}
                leadingIcon={<RotateCcw className="size-4" aria-hidden="true" />}
              >
                Reopen
              </Button>
            ) : (
              <Button
                size="sm"
                disabled={busy}
                onClick={() => onTransition('completed')}
                leadingIcon={<Check className="size-4" aria-hidden="true" />}
              >
                Complete
              </Button>
            )
          ) : null}
        </div>
      </div>

      <div className="tablet:grid-cols-2 grid min-w-0 gap-3">
        <FormControl id={`daily-action-owner-${action.id}`} label="Responsible staff">
          <DropdownSelect
            aria-label={`Responsible staff for ${action.title}`}
            value={action.owner_id ? String(action.owner_id) : ''}
            options={ownerOptions}
            onChange={(value) => onAssign(value ? Number(value) : null)}
            disabled={!canUpdate || busy}
          />
        </FormControl>
        <FormControl id={`daily-action-roadmap-${action.id}`} label="Supports turnaround action">
          <DropdownSelect
            aria-label={`Turnaround action supported by ${action.title}`}
            value={action.turnaround_action_id ? String(action.turnaround_action_id) : ''}
            options={actionRoadmapOptions}
            onChange={(value) => onLink(value ? Number(value) : null)}
            disabled={!canUpdate || busy || roadmapOptions.length === 0}
            placeholder={
              roadmapOptions.length ? 'Choose a roadmap action' : 'No active turnaround plan'
            }
          />
        </FormControl>
      </div>

      <div className="border-border-subtle flex flex-wrap items-center justify-between gap-2 border-t pt-3">
        <Button
          size="sm"
          variant="ghost"
          aria-expanded={showHistory}
          onClick={() => setShowHistory((visible) => !visible)}
          leadingIcon={<History className="size-4" aria-hidden="true" />}
        >
          {showHistory ? 'Hide history' : 'Completion history'}
        </Button>
        {action.completion_note ? (
          <p className="text-caption text-text-secondary max-w-full min-w-0 break-words">
            Latest note: {action.completion_note}
          </p>
        ) : null}
      </div>
      {showHistory ? (
        <ActionHistoryPanel userId={userId} scope={scopeKeyValue} actionId={action.id} />
      ) : null}
    </Card>
  )
}

function ActionTransitionDialog({
  action,
  transition,
  saving,
  onOpenChange,
  onSave,
}: {
  action: DailyAction
  transition: 'completed' | 'reopened'
  saving: boolean
  onOpenChange: (open: boolean) => void
  onSave: (note: string) => Promise<unknown>
}) {
  const [note, setNote] = useState('')
  const [formError, setFormError] = useState('')
  const title = transition === 'completed' ? 'Complete daily action' : 'Reopen daily action'

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setFormError('')
    try {
      await onSave(note.trim())
    } catch {
      setFormError('The update was not saved. Your note is still here; try again.')
    }
  }

  return (
    <Dialog
      open
      onOpenChange={onOpenChange}
      title={title}
      description={action.title}
      size="md"
      fitContent
      compactOnMobile
      dismissDisabled={saving}
      footer={
        <>
          <Button variant="outline" disabled={saving} onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            form="daily-action-transition-form"
            type="submit"
            isLoading={saving}
            leadingIcon={
              transition === 'completed' ? (
                <Check className="size-4" aria-hidden="true" />
              ) : (
                <RotateCcw className="size-4" aria-hidden="true" />
              )
            }
          >
            {transition === 'completed' ? 'Mark complete' : 'Reopen action'}
          </Button>
        </>
      }
    >
      <form
        id="daily-action-transition-form"
        onSubmit={(event) => void submit(event)}
        className="space-y-4"
      >
        {formError ? (
          <Alert tone="danger" role="alert" title="Action not updated">
            {formError}
          </Alert>
        ) : null}
        <FormSection className="space-y-4">
          <div className="rounded-control bg-surface-muted p-3">
            <p className="text-caption text-text-secondary">Audit history</p>
            <p className="text-body-sm text-text-primary mt-1">
              This change records the acting staff member, time, and note. Existing history is
              retained.
            </p>
          </div>
          <FormControl id="daily-action-transition-note" label="Note (optional)">
            <TextArea
              rows={3}
              maxLength={2000}
              value={note}
              onChange={(event) => setNote(event.currentTarget.value)}
              placeholder={
                transition === 'completed'
                  ? 'Add context on what was completed.'
                  : 'Explain why this action is being reopened.'
              }
            />
          </FormControl>
        </FormSection>
      </form>
    </Dialog>
  )
}

function TemplateDialog({
  branchName,
  branchId,
  templates,
  isLoading,
  isError,
  saving,
  onOpenChange,
  onRetry,
  onCreate,
}: {
  branchName: string
  branchId: number | null
  templates: DailyActionTemplate[]
  isLoading: boolean
  isError: boolean
  saving: boolean
  onOpenChange: (open: boolean) => void
  onRetry: () => void
  onCreate: (input: {
    title: string
    description: string
    branch_id: number | null
    severity: DailyActionTemplate['severity']
  }) => Promise<unknown>
}) {
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [severity, setSeverity] = useState<DailyActionTemplate['severity']>('warning')
  const [formError, setFormError] = useState('')

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setFormError('')
    if (title.trim().length < 3) {
      setFormError('Enter a clear task title of at least 3 characters.')
      return
    }
    try {
      await onCreate({
        title: title.trim(),
        description: description.trim(),
        branch_id: branchId,
        severity,
      })
      setTitle('')
      setDescription('')
    } catch {
      setFormError('The standard action was not saved. Please try again.')
    }
  }

  return (
    <Dialog
      open
      onOpenChange={onOpenChange}
      title="Daily action standards"
      description={`Manage the reusable actions for ${branchName}. Syncing adds missing actions without resetting existing work.`}
      size="lg"
      fitContent
      compactOnMobile
      dismissDisabled={saving}
      footer={
        <Button variant="outline" onClick={() => onOpenChange(false)}>
          Close
        </Button>
      }
    >
      <div className="space-y-5">
        <section aria-labelledby="daily-template-list-title">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <h3
                id="daily-template-list-title"
                className="text-label text-text-primary font-semibold"
              >
                Active standards
              </h3>
              <p className="text-caption text-text-secondary mt-1">
                New boards inherit shared standards and the selected branch’s standards.
              </p>
            </div>
            <StatusChip dense label={`${templates.length} standards`} tone="neutral" />
          </div>
          {isLoading ? (
            <Skeleton className="mt-3 h-28" />
          ) : isError ? (
            <SectionErrorState
              className="mt-3"
              description="Action standards could not be loaded."
              onRetry={onRetry}
            />
          ) : templates.length ? (
            <ul className="border-border-subtle rounded-control mt-3 divide-y border">
              {templates
                .filter((template) => template.is_active)
                .map((template) => (
                  <li
                    key={template.id}
                    className="flex min-w-0 flex-wrap justify-between gap-2 p-3"
                  >
                    <div className="min-w-0">
                      <p className="text-body-sm text-text-primary font-semibold break-words">
                        {template.title}
                      </p>
                      {template.description ? (
                        <p className="text-caption text-text-secondary mt-0.5 break-words">
                          {template.description}
                        </p>
                      ) : null}
                    </div>
                    <StatusChip
                      dense
                      label={
                        template.branch_id
                          ? (template.branch_name ?? 'Branch standard')
                          : 'Shared standard'
                      }
                      tone="neutral"
                    />
                  </li>
                ))}
            </ul>
          ) : (
            <EmptyState
              title="No daily standards yet"
              description="Create reusable actions here; individual one-off tasks are not supported."
              className="min-h-32"
            />
          )}
        </section>

        <form onSubmit={(event) => void submit(event)} className="space-y-4">
          {formError ? (
            <Alert tone="danger" role="alert">
              {formError}
            </Alert>
          ) : null}
          <FormSection className="space-y-4">
            <div>
              <h3 className="text-label text-text-primary font-semibold">
                Create a reusable action
              </h3>
              <p className="text-caption text-text-secondary mt-1">
                This standard will be available on future boards for {branchName}.
              </p>
            </div>
            <FormControl id="daily-template-title" label="Action title" required>
              <TextInput
                maxLength={255}
                value={title}
                onChange={(event) => setTitle(event.currentTarget.value)}
                placeholder="e.g. Review priority enquiries"
              />
            </FormControl>
            <FormControl id="daily-template-description" label="Description (optional)">
              <TextArea
                rows={3}
                value={description}
                onChange={(event) => setDescription(event.currentTarget.value)}
                maxLength={3000}
                placeholder="Describe the expected outcome or standard."
              />
            </FormControl>
            <FormControl id="daily-template-severity" label="Priority">
              <DropdownSelect
                value={severity}
                options={[
                  { value: 'critical', label: 'Critical' },
                  { value: 'warning', label: 'Standard' },
                  { value: 'success', label: 'Good practice' },
                ]}
                onChange={(value) => setSeverity(value as DailyActionTemplate['severity'])}
              />
            </FormControl>
            <Button
              type="submit"
              isLoading={saving}
              leadingIcon={<Plus className="size-4" aria-hidden="true" />}
            >
              Save standard
            </Button>
          </FormSection>
        </form>
      </div>
    </Dialog>
  )
}

export function MarketingDailyExecutionPage() {
  const navigate = useNavigate()
  const search = useSearch({
    from: '/_protected/marketing/daily-execution',
  }) as DailyExecutionSearch
  const queryClient = useQueryClient()
  const sessionQuery = useQuery(authSessionQueryOptions())
  const session = sessionQuery.data
  const userId = session?.user.id ?? 0
  const identity = scopeKey(session?.permissions ?? {}, session?.employee.employee_id ?? '')
  const scopeQuery = useQuery({
    ...revenueExecutionQueries.scope(userId, identity),
    enabled: Boolean(session),
  })
  const scope = scopeQuery.data
  const canView = Boolean(
    session && hasPermission(session.permissions, 'revenue_execution', 'view'),
  )
  const canList = Boolean(
    session && hasPermission(session.permissions, 'revenue_execution', 'list'),
  )
  const canCreate = Boolean(
    session && hasPermission(session.permissions, 'revenue_execution', 'create'),
  )
  const canUpdate = Boolean(
    session && hasPermission(session.permissions, 'revenue_execution', 'update'),
  )
  const canComplete = Boolean(
    session && hasPermission(session.permissions, 'revenue_execution', 'complete'),
  )
  const date = search.date || localDate()
  const branchId = scope ? selectedBranchId(search.branchId, scope) : null
  const scopeReady = Boolean(scope && (scope.scope === 'company' || branchId !== null))
  const branchLabel =
    branchId === null
      ? 'Company scope'
      : (scope?.branches.find((branch) => branch.id === branchId)?.branch_name ?? 'Selected branch')
  const boardKey = scope
    ? revenueExecutionQueryKeys.day(userId, identity, date, branchId)
    : ['marketing', 'revenue-execution', 'day', userId, date]
  const dayQuery = useQuery({
    queryKey: boardKey,
    queryFn: async ({ signal }) => {
      try {
        return await revenueExecutionApi.day(date, branchId, signal)
      } catch (error) {
        if (errorIsNotFound(error) && canCreate) {
          return revenueExecutionApi.openDay(date, branchId)
        }
        throw error
      }
    },
    enabled: canView && scopeReady,
    staleTime: 15_000,
    retry: false,
  })
  const summaryQuery = useQuery({
    queryKey: scope
      ? revenueExecutionQueryKeys.summary(userId, identity, date, branchId)
      : ['daily-summary', userId, date],
    queryFn: ({ signal }) => revenueExecutionApi.summary(date, branchId, signal),
    enabled: canView && scopeReady,
    retry: 1,
  })
  const month = date.slice(0, 7)
  const monthlyQuery = useQuery({
    queryKey: scope
      ? revenueExecutionQueryKeys.monthly(userId, identity, month, branchId)
      : ['monthly-execution', userId, month],
    queryFn: ({ signal }) => revenueExecutionApi.monthlySummary(month, branchId, signal),
    enabled: canView && scopeReady,
  })
  const staffQuery = useQuery({
    ...revenueExecutionQueries.staff(userId, identity, branchId),
    enabled: canList && scopeReady,
  })
  const templatesQuery = useQuery({
    ...revenueExecutionQueries.templates(userId, identity, branchId),
    enabled: canList && scopeReady,
  })
  const plansQuery = useQuery({
    ...revenueExecutionQueries.plans(userId, identity, branchId),
    enabled: canList && scopeReady,
  })
  const listedActivePlan = plansQuery.data?.find((plan) => plan.status === 'active')
  const activePlanQuery = useQuery({
    queryKey: scope
      ? [...revenueExecutionQueryKeys.all, userId, identity, 'active-plan-detail', branchId]
      : ['turnaround-active-plan', userId, branchId],
    queryFn: ({ signal }) =>
      canList
        ? revenueExecutionApi.plan(listedActivePlan!.id, signal)
        : revenueExecutionApi.activePlan(branchId, signal),
    enabled: Boolean(canView && scopeReady && (canList ? listedActivePlan : true)),
    retry: false,
  })
  const speedQuery = useQuery({
    queryKey: scope
      ? revenueExecutionQueryKeys.speedToLead(userId, identity, branchId)
      : ['speed-to-lead', userId, branchId],
    queryFn: ({ signal }) => revenueExecutionApi.speedToLead(branchId, signal),
    enabled: canView && scopeReady,
  })
  const scorecardQuery = useQuery({
    queryKey: scope
      ? revenueExecutionQueryKeys.scorecard(userId, identity, date, branchId)
      : ['activity-scorecard', userId, date, branchId],
    queryFn: ({ signal }) => revenueExecutionApi.activityScorecard(date, branchId, signal),
    enabled: canView && scopeReady,
  })

  const [transitionDialog, setTransitionDialog] = useState<{
    action: DailyAction
    transition: 'completed' | 'reopened'
  } | null>(null)
  const [templateDialogOpen, setTemplateDialogOpen] = useState(false)
  const [lastMessage, setLastMessage] = useState('')

  function updateSearch(patch: Partial<DailyExecutionSearch>) {
    setLastMessage('')
    void navigate({
      to: '/marketing/daily-execution',
      search: (previous: DailyExecutionSearch) => ({ ...previous, ...patch }),
      resetScroll: false,
    })
  }

  const invalidateBoard = async () => {
    if (scope) {
      await queryClient.invalidateQueries({
        queryKey: revenueExecutionQueryKeys.day(userId, identity, date, branchId),
      })
      await queryClient.invalidateQueries({
        queryKey: revenueExecutionQueryKeys.summary(userId, identity, date, branchId),
      })
      await queryClient.invalidateQueries({
        queryKey: revenueExecutionQueryKeys.monthly(userId, identity, month, branchId),
      })
    }
  }

  const updateMutation = useMutation({
    mutationFn: (input: {
      id: number
      owner_id?: number | null
      turnaround_action_id?: number | null
    }) =>
      revenueExecutionApi.updateDailyAction(input.id, {
        ...(Object.hasOwn(input, 'owner_id') ? { owner_id: input.owner_id } : {}),
        ...(Object.hasOwn(input, 'turnaround_action_id')
          ? { turnaround_action_id: input.turnaround_action_id }
          : {}),
      }),
    onSuccess: async () => {
      setLastMessage('Daily action updated.')
      await invalidateBoard()
    },
  })
  const transitionMutation = useMutation({
    mutationFn: (input: { id: number; transition: 'completed' | 'reopened'; note: string }) =>
      input.transition === 'completed'
        ? revenueExecutionApi.completeDailyAction(input.id, input.note)
        : revenueExecutionApi.reopenDailyAction(input.id, input.note),
    onSuccess: async (_result, variables) => {
      setTransitionDialog(null)
      setLastMessage(
        variables.transition === 'completed' ? 'Action marked complete.' : 'Action reopened.',
      )
      await invalidateBoard()
      await queryClient.invalidateQueries({
        queryKey: [
          ...revenueExecutionQueryKeys.all,
          userId,
          identity,
          'daily-history',
          variables.id,
        ],
      })
    },
  })
  const templateMutation = useMutation({
    mutationFn: (input: {
      title: string
      description: string
      branch_id: number | null
      severity: DailyActionTemplate['severity']
    }) => revenueExecutionApi.createTemplate(input),
    onSuccess: async () => {
      if (scope)
        await queryClient.invalidateQueries({
          queryKey: revenueExecutionQueryKeys.templates(userId, identity, branchId),
        })
      setLastMessage(
        'Reusable action standard created. Sync standards to add missing actions to this board.',
      )
    },
  })
  const syncMutation = useMutation({
    mutationFn: () => revenueExecutionApi.openDay(date, branchId, true),
    onSuccess: async () => {
      setLastMessage('Missing standard actions have been added. Existing daily work was preserved.')
      await invalidateBoard()
    },
  })

  const branches = scope?.branches ?? []
  const branchOptions: DropdownSelectOption[] = [
    ...(scope?.scope === 'company'
      ? [
          {
            value: 'company',
            label: 'Company scope',
            description: 'Only company-level work; branch boards remain separate.',
          },
        ]
      : []),
    ...branches.map((branch) => ({
      value: String(branch.id),
      label: branch.branch_name,
      description: branch.branch_id,
    })),
  ]
  const selectedScopeValue = branchId === null ? 'company' : String(branchId)
  const staffOptions: DropdownSelectOption[] = (staffQuery.data ?? []).map((staff) => ({
    value: String(staff.id),
    label: staff.name,
    description: [staff.role_name, staff.branch_name ?? 'Company-wide'].filter(Boolean).join(' · '),
  }))
  const roadmapActions: TurnaroundAction[] = (activePlanQuery.data?.roadmap ?? []).flatMap(
    (phase) => phase.actions,
  )
  const activePlanPending = canList
    ? plansQuery.isPending || Boolean(listedActivePlan && activePlanQuery.isPending)
    : activePlanQuery.isPending
  const activePlanNotFound =
    activePlanQuery.error instanceof ApiError && activePlanQuery.error.status === 404
  const roadmapOptions: DropdownSelectOption[] = roadmapActions.map((action) => ({
    value: String(action.id),
    label: action.title,
    description: `${action.phase_display} · ${action.week_label}`,
  }))
  const day = dayQuery.data
  const isHistorical = date < localDate()

  return (
    <PageLayout
      title="Daily execution"
      subtitle="Branch-first operating board for revenue actions, follow-ups, and accountable completion."
      leading={
        <span className="bg-primary-subtle text-primary rounded-control flex size-11 items-center justify-center">
          <CalendarCheck2 className="size-5" aria-hidden="true" />
        </span>
      }
      actionsInline
      actions={
        canCreate ? (
          <Button
            variant="outline"
            size="sm"
            aria-label="Open action standards"
            className="max-[480px]:text-caption max-[480px]:min-h-9 max-[480px]:px-3 max-[361px]:size-9 max-[361px]:px-0"
            onClick={() => setTemplateDialogOpen(true)}
            leadingIcon={<Plus className="size-4" aria-hidden="true" />}
          >
            <ResponsivePageActionLabel full="Action standards" compact="Standards" />
          </Button>
        ) : undefined
      }
    >
      {sessionQuery.isPending || scopeQuery.isPending ? <Skeleton className="h-32" /> : null}
      {sessionQuery.isError || scopeQuery.isError ? (
        <Card className="tablet:p-6 p-4" elevation="sm">
          <ErrorState
            title="Revenue execution could not load"
            description="Check your access and connection, then try again."
            error={sessionQuery.error ?? scopeQuery.error}
            action={
              <Button
                variant="outline"
                onClick={() => {
                  void sessionQuery.refetch()
                  void scopeQuery.refetch()
                }}
              >
                Try again
              </Button>
            }
          />
        </Card>
      ) : null}
      {!canView && session ? (
        <Card className="tablet:p-6 p-4" elevation="sm">
          <EmptyState
            title="Revenue execution access required"
            description="Ask an administrator for view access to Revenue Execution."
            icon={<ShieldCheck className="size-6" aria-hidden="true" />}
          />
        </Card>
      ) : null}

      {scope && canView ? (
        <div className="space-y-5">
          <Card
            className="tablet:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] tablet:items-end tablet:p-5 grid min-w-0 gap-4 p-4"
            elevation="sm"
          >
            {branchOptions.length > 1 ? (
              <FormControl
                id="daily-execution-scope"
                label="Board scope"
                description="Choose one board. Company scope does not combine branch boards."
              >
                <DropdownSelect
                  value={selectedScopeValue}
                  options={branchOptions}
                  onChange={(value) => updateSearch({ branchId: value })}
                />
              </FormControl>
            ) : (
              <div className="min-w-0">
                <p className="text-overline text-text-secondary tracking-wide uppercase">
                  Board scope
                </p>
                <p className="text-label text-text-primary mt-1 font-semibold">{branchLabel}</p>
                <p className="text-caption text-text-secondary mt-0.5">
                  One company or branch board at a time
                </p>
              </div>
            )}
            <FormControl
              id="daily-execution-date"
              label="Execution date"
              description={
                isHistorical
                  ? 'Historical board. Updates are allowed and every completion change is retained in history.'
                  : 'Choose a day to review or update its execution board.'
              }
            >
              <DatePickerField
                value={date}
                onValueChange={(value) => updateSearch({ date: value })}
              />
            </FormControl>
            <div className="flex flex-wrap gap-2">
              {canCreate ? (
                <Button
                  variant="outline"
                  size="sm"
                  disabled={syncMutation.isPending}
                  isLoading={syncMutation.isPending}
                  onClick={() => syncMutation.mutate()}
                  leadingIcon={<RefreshCw className="size-4" aria-hidden="true" />}
                >
                  Sync standards
                </Button>
              ) : null}
              <Button variant="ghost" size="sm" onClick={() => updateSearch({ date: localDate() })}>
                Today
              </Button>
            </div>
          </Card>

          {isHistorical ? (
            <Alert tone="info" title="Historical execution board">
              This board remains editable. Completion and reopening changes are recorded with the
              staff member, timestamp, and note.
            </Alert>
          ) : null}
          {lastMessage ? (
            <Alert tone="success" role="status">
              {lastMessage}
            </Alert>
          ) : null}
          {syncMutation.isError ||
          updateMutation.isError ||
          transitionMutation.isError ||
          templateMutation.isError ? (
            <Alert tone="danger" role="alert" title="The update was not saved">
              {String(
                syncMutation.error ??
                  updateMutation.error ??
                  transitionMutation.error ??
                  templateMutation.error,
              )}
            </Alert>
          ) : null}

          <section
            aria-label="Daily execution summary"
            className="phone:grid-cols-2 wide:grid-cols-4 grid min-w-0 gap-3"
          >
            {summaryQuery.isError ? (
              <SummaryUnavailable
                className="phone:col-span-2 wide:col-span-4"
                description="The daily metrics could not be loaded; the action board remains available."
                onRetry={() => void summaryQuery.refetch()}
              />
            ) : summaryQuery.data ? (
              <>
                <MarketingMetricCard
                  label="Actions completed"
                  value={`${summaryQuery.data.completed_actions} / ${summaryQuery.data.total_actions}`}
                  detail={`${summaryQuery.data.completion_pct}% of this board`}
                  icon={<Check className="size-5" aria-hidden="true" />}
                />
                <MarketingMetricCard
                  label="Lead response breaches"
                  value={String(summaryQuery.data.sla_breaches)}
                  detail="Active leads past their response SLA"
                  icon={<CircleAlert className="size-5" aria-hidden="true" />}
                />
                <MarketingMetricCard
                  label="Hot opportunities"
                  value={String(summaryQuery.data.hot_opportunities)}
                  detail="Active leads scored 75 or higher"
                  icon={<Flame className="size-5" aria-hidden="true" />}
                />
                <MarketingMetricCard
                  label="Follow-ups due"
                  value={String(summaryQuery.data.next_actions_due)}
                  detail="Due by the end of this board date"
                  icon={<Clock3 className="size-5" aria-hidden="true" />}
                />
              </>
            ) : (
              <>
                <Skeleton className="h-32" />
                <Skeleton className="h-32" />
                <Skeleton className="h-32" />
                <Skeleton className="h-32" />
              </>
            )}
          </section>

          <Card className="min-w-0 overflow-hidden p-0" elevation="sm">
            <div className="from-primary-subtle/80 to-surface border-border-subtle tablet:p-5 flex min-w-0 flex-wrap items-start justify-between gap-3 border-b bg-gradient-to-r p-4">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-h3 text-text-primary font-semibold">{dateLabel(date)}</h2>
                  <StatusChip dense label={branchLabel} tone="primary" />
                </div>
                <p className="text-body-sm text-text-secondary mt-1">
                  Daily actions are generated from active standards; branch work inherits shared
                  company standards.
                </p>
              </div>
              {day ? (
                <div className="w-full max-w-xs min-w-44">
                  <div className="mb-1.5 flex justify-between gap-3">
                    <span className="text-caption text-text-secondary">Board completion</span>
                    <span className="text-caption text-text-primary font-semibold tabular-nums">
                      {day.completion_pct}%
                    </span>
                  </div>
                  <ProgressBar value={day.completion_pct} label="Daily board completion" />
                </div>
              ) : null}
            </div>
            <div className="tablet:p-5 space-y-3 p-4">
              {dayQuery.isPending ? (
                <>
                  <Skeleton className="h-44" />
                  <Skeleton className="h-44" />
                </>
              ) : null}
              {dayQuery.isError && errorIsNotFound(dayQuery.error) && !canCreate ? (
                <EmptyState
                  title="No board has been opened for this date"
                  description="Ask a Revenue Execution manager to open this board, or choose a date with existing daily work."
                  icon={<CalendarCheck2 className="size-6" aria-hidden="true" />}
                />
              ) : null}
              {dayQuery.isError && !errorIsNotFound(dayQuery.error) ? (
                <SectionErrorState
                  description="The execution board could not be loaded."
                  error={dayQuery.error}
                  onRetry={() => void dayQuery.refetch()}
                />
              ) : null}
              {day && day.actions.length === 0 ? (
                <EmptyState
                  title="No standard actions on this board"
                  description="Create reusable action standards, then sync them to add only missing tasks to this board."
                  icon={<ListChecks className="size-6" aria-hidden="true" />}
                  action={
                    canCreate ? (
                      <Button
                        variant="outline"
                        onClick={() => setTemplateDialogOpen(true)}
                        leadingIcon={<Plus className="size-4" aria-hidden="true" />}
                      >
                        Create an action standard
                      </Button>
                    ) : undefined
                  }
                />
              ) : null}
              {day?.actions.map((action) => (
                <DailyActionCard
                  key={action.id}
                  action={action}
                  staffOptions={staffOptions}
                  roadmapOptions={roadmapOptions}
                  canUpdate={canUpdate}
                  canComplete={canComplete}
                  userId={userId}
                  scopeKeyValue={identity}
                  busy={updateMutation.isPending || transitionMutation.isPending}
                  onAssign={(ownerId) =>
                    updateMutation.mutate({ id: action.id, owner_id: ownerId })
                  }
                  onLink={(turnaroundActionId) =>
                    updateMutation.mutate({
                      id: action.id,
                      turnaround_action_id: turnaroundActionId,
                    })
                  }
                  onTransition={(transition) => setTransitionDialog({ action, transition })}
                />
              ))}
            </div>
          </Card>

          <div className="desktop:grid-cols-2 grid min-w-0 gap-5">
            <Card className="tablet:p-5 min-w-0 space-y-4 p-4" elevation="sm">
              <div className="flex min-w-0 items-start justify-between gap-3">
                <div>
                  <h2 className="text-h3 text-text-primary font-semibold">
                    13-week action support
                  </h2>
                  <p className="text-body-sm text-text-secondary mt-1">
                    Link daily work to an action in this same-scope active plan.
                  </p>
                </div>
                <Target className="text-primary size-5 shrink-0" aria-hidden="true" />
              </div>
              {activePlanPending ? (
                <Skeleton className="h-24" />
              ) : activePlanQuery.data ? (
                <div className="rounded-control bg-surface-muted min-w-0 p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-label text-text-primary font-semibold break-words">
                      {activePlanQuery.data.plan.name}
                    </p>
                    <StatusChip
                      dense
                      label={`${activePlanQuery.data.plan.completion_pct}% complete`}
                      tone="primary"
                    />
                  </div>
                  <p className="text-caption text-text-secondary mt-1">
                    {activePlanQuery.data.plan.completed_actions} of{' '}
                    {activePlanQuery.data.plan.total_actions} fixed roadmap actions complete ·{' '}
                    {activePlanQuery.data.plan.branch_name ?? 'Company scope'}
                  </p>
                  <ProgressBar
                    className="mt-3"
                    value={activePlanQuery.data.plan.completion_pct}
                    label="Turnaround plan progress"
                  />
                </div>
              ) : (
                <EmptyState
                  className="min-h-36"
                  title="No active plan in this scope"
                  description="Daily tasks remain independent. Create or activate a matching company or branch plan to link supporting work."
                />
              )}
              {activePlanQuery.isError && !activePlanNotFound ? (
                <SectionErrorState
                  description="The active turnaround plan could not be loaded."
                  error={activePlanQuery.error}
                  onRetry={() => void activePlanQuery.refetch()}
                />
              ) : null}
              {day?.actions.some((action) => action.turnaround_action_id) ? (
                <p className="text-caption text-text-secondary">
                  {day.actions.filter((action) => action.turnaround_action_id).length} daily actions
                  support the active roadmap.
                </p>
              ) : null}
            </Card>

            <Card className="tablet:p-5 min-w-0 space-y-4 p-4" elevation="sm">
              <div className="flex min-w-0 items-start justify-between gap-3">
                <div>
                  <h2 className="text-h3 text-text-primary font-semibold">Monthly rhythm</h2>
                  <p className="text-body-sm text-text-secondary mt-1">
                    Historical totals for {month} in {branchLabel.toLowerCase()}.
                  </p>
                </div>
                <CalendarCheck2 className="text-primary size-5 shrink-0" aria-hidden="true" />
              </div>
              {monthlyQuery.isPending ? (
                <Skeleton className="h-24" />
              ) : monthlyQuery.isError ? (
                <SummaryUnavailable
                  description="Monthly execution metrics are unavailable."
                  onRetry={() => void monthlyQuery.refetch()}
                />
              ) : (
                <div className="phone:grid-cols-2 grid gap-3">
                  <div className="rounded-control bg-surface-muted p-3">
                    <p className="text-overline text-text-secondary uppercase">Board days opened</p>
                    <p className="text-h2 text-text-primary mt-1 font-semibold tabular-nums">
                      {monthlyQuery.data.total_days}
                    </p>
                  </div>
                  <div className="rounded-control bg-surface-muted p-3">
                    <p className="text-overline text-text-secondary uppercase">
                      Average completion
                    </p>
                    <p className="text-h2 text-text-primary mt-1 font-semibold tabular-nums">
                      {Math.round(monthlyQuery.data.average_completion_pct)}%
                    </p>
                  </div>
                  <div className="rounded-control bg-surface-muted p-3">
                    <p className="text-overline text-text-secondary uppercase">
                      Fully completed days
                    </p>
                    <p className="text-h2 text-text-primary mt-1 font-semibold tabular-nums">
                      {monthlyQuery.data.fully_completed_days}
                    </p>
                  </div>
                  <div className="rounded-control bg-surface-muted p-3">
                    <p className="text-overline text-text-secondary uppercase">Open actions</p>
                    <p className="text-h2 text-text-primary mt-1 font-semibold tabular-nums">
                      {monthlyQuery.data.open_actions}
                    </p>
                  </div>
                </div>
              )}
            </Card>
          </div>

          <Card className="desktop:grid-cols-2 tablet:p-5 grid min-w-0 gap-5 p-4" elevation="sm">
            <section className="min-w-0" aria-labelledby="daily-speed-title">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 id="daily-speed-title" className="text-h3 text-text-primary font-semibold">
                    Lead response queue
                  </h2>
                  <p className="text-body-sm text-text-secondary mt-1">
                    Priority follow-ups, overdue responses, and hot opportunities for this scope.
                  </p>
                </div>
                <AlertTriangle
                  className="text-warning-foreground size-5 shrink-0"
                  aria-hidden="true"
                />
              </div>
              {speedQuery.isPending ? (
                <Skeleton className="mt-3 h-32" />
              ) : speedQuery.isError ? (
                <SectionErrorState
                  className="mt-3"
                  description="The lead response queue is unavailable."
                  onRetry={() => void speedQuery.refetch()}
                  error={speedQuery.error}
                />
              ) : speedQuery.data.length ? (
                <ul className="mt-3 space-y-2">
                  {speedQuery.data.slice(0, 6).map((lead) => (
                    <li
                      key={lead.lead_id}
                      className="rounded-control bg-surface-muted flex min-w-0 flex-wrap items-center justify-between gap-2 p-3"
                    >
                      <div className="min-w-0">
                        <p className="text-body-sm text-text-primary font-semibold break-words">
                          {lead.full_name}
                        </p>
                        <p className="text-caption text-text-secondary mt-0.5 break-words">
                          {lead.recommended_action}
                        </p>
                      </div>
                      <StatusChip
                        dense
                        label={lead.sla_status.replaceAll('_', ' ')}
                        tone={
                          lead.sla_status === 'breached'
                            ? 'danger'
                            : lead.priority === 'hot'
                              ? 'warning'
                              : 'neutral'
                        }
                      />
                    </li>
                  ))}
                </ul>
              ) : (
                <EmptyState
                  className="min-h-36"
                  title="Response queue is clear"
                  description="No active leads currently meet the response-risk or priority criteria."
                />
              )}
            </section>
            <section
              className="border-border-subtle desktop:border-t-0 desktop:border-l desktop:pt-0 desktop:pl-5 min-w-0 border-t pt-5"
              aria-labelledby="daily-scorecard-title"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2
                    id="daily-scorecard-title"
                    className="text-h3 text-text-primary font-semibold"
                  >
                    Activity scorecard
                  </h2>
                  <p className="text-body-sm text-text-secondary mt-1">
                    Role-level daily standard versus actual activity.
                  </p>
                </div>
                <ShieldCheck className="text-primary size-5 shrink-0" aria-hidden="true" />
              </div>
              {scorecardQuery.isPending ? (
                <Skeleton className="mt-3 h-32" />
              ) : scorecardQuery.isError ? (
                <SectionErrorState
                  className="mt-3"
                  description="The activity scorecard could not be loaded."
                  onRetry={() => void scorecardQuery.refetch()}
                  error={scorecardQuery.error}
                />
              ) : scorecardQuery.data.length ? (
                <div className="mt-3 space-y-2">
                  {scorecardQuery.data.map((row, index) => (
                    <div
                      key={`${row.role}-${index}`}
                      className="rounded-control bg-surface-muted min-w-0 p-3"
                    >
                      <div className="flex flex-wrap justify-between gap-2">
                        <p className="text-body-sm text-text-primary font-semibold">{row.role}</p>
                        <StatusChip
                          dense
                          label={`${row.score}%`}
                          tone={
                            row.score >= 80 ? 'success' : row.score >= 50 ? 'warning' : 'danger'
                          }
                        />
                      </div>
                      <p className="text-caption text-text-secondary mt-1 break-words">
                        Standard: {row.daily_standard} · Actual: {row.actual}
                      </p>
                      {row.manager_focus ? (
                        <p className="text-caption text-text-secondary mt-1 break-words">
                          Focus: {row.manager_focus}
                        </p>
                      ) : null}
                    </div>
                  ))}
                </div>
              ) : (
                <EmptyState
                  className="min-h-36"
                  title="No activity recorded yet"
                  description="Role activity will appear here as staff record work against this day."
                />
              )}
            </section>
          </Card>
        </div>
      ) : null}

      {templateDialogOpen && scope ? (
        <TemplateDialog
          branchId={branchId}
          branchName={branchLabel}
          templates={templatesQuery.data ?? []}
          isLoading={templatesQuery.isPending}
          isError={templatesQuery.isError}
          saving={templateMutation.isPending}
          onOpenChange={setTemplateDialogOpen}
          onRetry={() => void templatesQuery.refetch()}
          onCreate={(input) => templateMutation.mutateAsync(input)}
        />
      ) : null}
      {transitionDialog ? (
        <ActionTransitionDialog
          key={`${transitionDialog.action.id}-${transitionDialog.transition}`}
          action={transitionDialog.action}
          transition={transitionDialog.transition}
          saving={transitionMutation.isPending}
          onOpenChange={(open) => {
            if (!open) setTransitionDialog(null)
          }}
          onSave={(note) =>
            transitionMutation.mutateAsync({
              id: transitionDialog.action.id,
              transition: transitionDialog.transition,
              note,
            })
          }
        />
      ) : null}
    </PageLayout>
  )
}
