import { useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate, useSearch } from '@tanstack/react-router'
import {
  ArrowDownToLine,
  CalendarRange,
  Check,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  FileText,
  History,
  Plus,
  RotateCcw,
  ShieldCheck,
  Target,
  Users,
} from 'lucide-react'

import { ApiError } from '@/shared/api/api-error'
import { authSessionQueryOptions, hasPermission } from '@/shared/auth/session'
import { presentError } from '@/shared/errors'
import { Alert } from '@/shared/ui/alert'
import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'
import { DatePickerField } from '@/shared/ui/date-picker-field'
import { Dialog } from '@/shared/ui/dialog'
import { DropdownSelect, type DropdownSelectOption } from '@/shared/ui/dropdown-select'
import { EmptyState, ErrorState, SectionErrorState, Skeleton } from '@/shared/ui/feedback-states'
import { FormControl, TextArea, TextInput } from '@/shared/ui/form-control'
import { FormSection } from '@/shared/ui/form-section'
import { ResponsivePageActionLabel } from '@/shared/ui/page-header'
import { PageLayout } from '@/shared/ui/page-layout'
import { ProgressBar } from '@/shared/ui/progress-bar'
import { StatusChip } from '@/shared/ui/status-chip'
import {
  revenueExecutionApi,
  type ActionTransitionEvent,
  type RevenueExecutionScope,
  type TurnaroundAction,
  type TurnaroundPlanDetail,
} from '../features/revenue-execution/revenue-execution.api'
import {
  revenueExecutionQueryKeys,
  revenueExecutionQueries,
} from '../features/revenue-execution/revenue-execution.queries'
import type { TurnaroundSearch } from '../features/revenue-execution/revenue-execution.search'
import { MarketingMetricCard } from '../shared/marketing-metric-card'

const PHASES = [
  {
    id: 'stabilise',
    title: 'Stabilise',
    period: 'Weeks 1–2',
    tone: 'danger' as const,
    copy: 'Restore control and close immediate commercial gaps.',
  },
  {
    id: 'standardise',
    title: 'Standardise',
    period: 'Weeks 3–6',
    tone: 'warning' as const,
    copy: 'Make the operating rhythm consistent and measurable.',
  },
  {
    id: 'scale',
    title: 'Scale & expand',
    period: 'Weeks 7–13',
    tone: 'success' as const,
    copy: 'Build repeatable growth from the proven operating model.',
  },
]

function actionErrorMessage(error: unknown, fallback: string) {
  if (error instanceof ApiError) return presentError(error, 'form-submit').message
  return error instanceof Error ? error.message : fallback
}

function localDate(date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

function humanDate(value: string | null | undefined): string {
  if (!value) return 'Date unavailable'
  const parsed = new Date(`${value.slice(0, 10)}T00:00:00`)
  return Number.isNaN(parsed.getTime())
    ? value
    : new Intl.DateTimeFormat('en-NG', { day: 'numeric', month: 'short', year: 'numeric' }).format(
        parsed,
      )
}

function timestampLabel(value: string): string {
  const parsed = new Date(value)
  return Number.isNaN(parsed.getTime())
    ? value
    : new Intl.DateTimeFormat('en-NG', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
      }).format(parsed)
}

function phaseTitle(phase: string): string {
  return PHASES.find((item) => item.id === phase)?.title ?? phase.replaceAll('_', ' ')
}

function selectBranch(value: string, scope: RevenueExecutionScope): number | null {
  if (scope.scope === 'company' && value === 'company') return null
  const id = Number(value)
  return Number.isInteger(id) && scope.branches.some((branch) => branch.id === id)
    ? id
    : scope.default_branch_id
}

function scopeIdentity(permissions: Record<string, string[]>, employeeId: string): string {
  const signature = Object.entries(permissions)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, actions]) => `${key}:${[...actions].sort().join(',')}`)
    .join('|')
  return `${employeeId}:${signature}`
}

function PlanFormDialog({
  scope,
  branchId,
  staffOptions,
  saving,
  onOpenChange,
  onCreate,
}: {
  scope: RevenueExecutionScope
  branchId: number | null
  staffOptions: DropdownSelectOption[]
  saving: boolean
  onOpenChange: (open: boolean) => void
  onCreate: (input: {
    name: string
    start_date: string
    end_date?: string
    branch_id: number | null
    primary_owner_id: number | null
  }) => Promise<unknown>
}) {
  const [name, setName] = useState('')
  const [startDate, setStartDate] = useState(localDate())
  const [endDate, setEndDate] = useState('')
  const [ownerId, setOwnerId] = useState('')
  const [error, setError] = useState('')
  const branchName =
    branchId === null
      ? 'Company scope'
      : (scope.branches.find((branch) => branch.id === branchId)?.branch_name ?? 'Selected branch')

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    if (name.trim().length < 3) {
      setError('Enter a clear plan name of at least 3 characters.')
      return
    }
    if (endDate && endDate < startDate) {
      setError('The end date must be on or after the start date.')
      return
    }
    try {
      await onCreate({
        name: name.trim(),
        start_date: startDate,
        ...(endDate ? { end_date: endDate } : {}),
        branch_id: branchId,
        primary_owner_id: ownerId ? Number(ownerId) : null,
      })
    } catch {
      setError('The plan was not created. Check the dates and scope, then try again.')
    }
  }

  return (
    <Dialog
      open
      onOpenChange={onOpenChange}
      title="Create 13-week plan"
      description={`A fixed 13-action roadmap for ${branchName}. The selected scope cannot be changed later.`}
      size="lg"
      fitContent
      compactOnMobile
      dismissDisabled={saving}
      footer={
        <>
          <Button variant="outline" disabled={saving} onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            form="turnaround-plan-form"
            type="submit"
            isLoading={saving}
            leadingIcon={<Plus className="size-4" aria-hidden="true" />}
          >
            Create plan
          </Button>
        </>
      }
    >
      <form
        id="turnaround-plan-form"
        onSubmit={(event) => void submit(event)}
        className="space-y-4"
      >
        {error ? (
          <Alert tone="danger" role="alert" title="Plan not created">
            {error}
          </Alert>
        ) : null}
        <FormSection className="space-y-4">
          <FormControl id="turnaround-plan-name" label="Plan name" required>
            <TextInput
              value={name}
              onChange={(event) => setName(event.currentTarget.value)}
              maxLength={255}
              placeholder="e.g. Q1 revenue turnaround"
            />
          </FormControl>
          <div className="tablet:grid-cols-2 grid min-w-0 gap-4">
            <FormControl id="turnaround-start-date" label="Start date" required>
              <DatePickerField value={startDate} onValueChange={setStartDate} />
            </FormControl>
            <FormControl
              id="turnaround-end-date"
              label="End date"
              description="Leave blank to use the 13-week end date."
            >
              <DatePickerField
                value={endDate}
                onValueChange={setEndDate}
                min={startDate}
                clearable
              />
            </FormControl>
          </div>
          <FormControl id="turnaround-plan-owner" label="Plan owner (optional)">
            <DropdownSelect
              value={ownerId}
              options={[{ value: '', label: 'No plan owner assigned' }, ...staffOptions]}
              onChange={setOwnerId}
              searchable
              searchPlaceholder="Find staff"
            />
          </FormControl>
          <div className="rounded-control bg-surface-muted flex flex-wrap items-start gap-3 p-3.5">
            <span className="bg-primary-subtle text-primary rounded-control flex size-9 shrink-0 items-center justify-center">
              <ShieldCheck className="size-4" aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-label text-text-primary font-semibold">13 fixed actions</p>
              <p className="text-caption text-text-secondary mt-0.5">
                The standard phases and actions are seeded by the backend and remain intact for this
                plan.
              </p>
            </div>
          </div>
        </FormSection>
      </form>
    </Dialog>
  )
}

function TransitionDialog({
  action,
  transition,
  saving,
  onOpenChange,
  onSave,
}: {
  action: TurnaroundAction
  transition: 'completed' | 'reopened'
  saving: boolean
  onOpenChange: (open: boolean) => void
  onSave: (note: string) => Promise<unknown>
}) {
  const [note, setNote] = useState('')
  const [error, setError] = useState('')

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    try {
      await onSave(note.trim())
    } catch {
      setError('The action was not updated. Your note is still here; try again.')
    }
  }

  return (
    <Dialog
      open
      onOpenChange={onOpenChange}
      title={transition === 'completed' ? 'Complete roadmap action' : 'Reopen roadmap action'}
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
            form="turnaround-action-transition-form"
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
        id="turnaround-action-transition-form"
        onSubmit={(event) => void submit(event)}
        className="space-y-4"
      >
        {error ? (
          <Alert tone="danger" role="alert" title="Action not updated">
            {error}
          </Alert>
        ) : null}
        <FormSection className="space-y-4">
          <div className="rounded-control bg-surface-muted p-3">
            <p className="text-caption text-text-secondary">Completion history</p>
            <p className="text-body-sm text-text-primary mt-1">
              The change records the acting staff member, time, and note. Earlier history stays
              available.
            </p>
          </div>
          <FormControl id="turnaround-action-note" label="Note (optional)">
            <TextArea
              rows={3}
              maxLength={2000}
              value={note}
              onChange={(event) => setNote(event.currentTarget.value)}
              placeholder={
                transition === 'completed'
                  ? 'Add evidence or context for this action.'
                  : 'Explain why this action is being reopened.'
              }
            />
          </FormControl>
        </FormSection>
      </form>
    </Dialog>
  )
}

function PlanLifecycleDialog({
  plan,
  action,
  saving,
  onOpenChange,
  onConfirm,
}: {
  plan: { name: string }
  action: 'activate' | 'close'
  saving: boolean
  onOpenChange: (open: boolean) => void
  onConfirm: () => void
}) {
  const activating = action === 'activate'
  return (
    <Dialog
      open
      onOpenChange={onOpenChange}
      title={activating ? 'Activate this plan?' : 'Close this plan?'}
      description={plan.name}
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
            variant={activating ? 'primary' : 'danger'}
            isLoading={saving}
            disabled={saving}
            onClick={onConfirm}
          >
            {activating ? 'Activate plan' : 'Close plan'}
          </Button>
        </>
      }
    >
      <Alert
        tone={activating ? 'warning' : 'info'}
        title={activating ? 'Scope-level plan change' : 'History will be retained'}
      >
        {activating
          ? 'Any other active plan for this same company or branch scope will be archived. Its actions, completion history, and linked daily work will remain available.'
          : 'The plan will no longer be active. Its 13 actions, completion history, and linked daily work will remain available.'}
      </Alert>
    </Dialog>
  )
}

function TurnaroundHistory({
  userId,
  identity,
  actionId,
}: {
  userId: number
  identity: string
  actionId: number
}) {
  const query = useQuery({
    queryKey: revenueExecutionQueryKeys.turnaroundHistory(userId, identity, actionId),
    queryFn: ({ signal }) => revenueExecutionApi.turnaroundActionHistory(actionId, signal),
  })
  if (query.isPending)
    return <p className="text-caption text-text-secondary mt-3">Loading action history…</p>
  if (query.isError)
    return (
      <SectionErrorState
        className="mt-3"
        description="This action history could not be loaded."
        error={query.error}
        onRetry={() => void query.refetch()}
      />
    )
  if (!query.data.length)
    return <p className="text-caption text-text-secondary mt-3">No completion changes recorded.</p>
  return (
    <ol className="border-border-subtle mt-3 space-y-3 border-l pl-4">
      {query.data.map((event: ActionTransitionEvent) => (
        <li key={event.id}>
          <p className="text-label text-text-primary font-semibold">
            {event.transition === 'completed' ? 'Marked complete' : 'Reopened'}{' '}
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

function RoadmapActionCard({
  action,
  staffOptions,
  canUpdate,
  canComplete,
  userId,
  identity,
  busy,
  onAssign,
  onTransition,
}: {
  action: TurnaroundAction
  staffOptions: DropdownSelectOption[]
  canUpdate: boolean
  canComplete: boolean
  userId: number
  identity: string
  busy: boolean
  onAssign: (ownerId: number | null) => void
  onTransition: (transition: 'completed' | 'reopened') => void
}) {
  const [historyOpen, setHistoryOpen] = useState(false)
  return (
    <Card className="tablet:p-5 min-w-0 space-y-4 p-4" elevation="sm">
      <div className="flex min-w-0 flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 flex-1 items-start gap-3">
          <span
            className={`rounded-control flex size-10 shrink-0 items-center justify-center ${action.status === 'completed' ? 'bg-success-subtle text-success-foreground' : 'bg-primary-subtle text-primary'}`}
          >
            {action.status === 'completed' ? (
              <Check className="size-5" aria-hidden="true" />
            ) : (
              <Target className="size-5" aria-hidden="true" />
            )}
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <h4 className="text-label text-text-primary min-w-0 font-semibold break-words">
                {action.title}
              </h4>
              <StatusChip
                dense
                label={action.status === 'completed' ? 'Completed' : 'Open'}
                tone={action.status === 'completed' ? 'success' : 'neutral'}
              />
            </div>
            <p className="text-caption text-text-secondary mt-1">
              {action.week_label} · {action.owner_name || action.owner_text || 'No owner assigned'}
            </p>
            {action.completed_at ? (
              <p className="text-caption text-text-secondary mt-1">
                Completed {timestampLabel(action.completed_at)}
                {action.completed_by_name ? ` by ${action.completed_by_name}` : ''}
              </p>
            ) : null}
            {action.completion_note ? (
              <p className="text-body-sm text-text-secondary mt-2 break-words whitespace-pre-line">
                {action.completion_note}
              </p>
            ) : null}
          </div>
        </div>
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
      <div className="tablet:grid-cols-[minmax(0,1fr)_auto] tablet:items-end grid min-w-0 gap-3">
        <FormControl id={`turnaround-owner-${action.id}`} label="Responsible staff">
          <DropdownSelect
            value={action.owner_id ? String(action.owner_id) : ''}
            options={[{ value: '', label: 'No owner assigned' }, ...staffOptions]}
            onChange={(value) => onAssign(value ? Number(value) : null)}
            disabled={!canUpdate || busy}
            searchable
            searchPlaceholder="Find staff"
          />
        </FormControl>
        <Button
          size="sm"
          variant="ghost"
          aria-expanded={historyOpen}
          onClick={() => setHistoryOpen((open) => !open)}
          leadingIcon={<History className="size-4" aria-hidden="true" />}
        >
          {historyOpen ? 'Hide history' : 'History'}
        </Button>
      </div>
      {historyOpen ? (
        <TurnaroundHistory userId={userId} identity={identity} actionId={action.id} />
      ) : null}
    </Card>
  )
}

function DetailSections({ detail }: { detail: TurnaroundPlanDetail }) {
  const [open, setOpen] = useState<'governance' | 'contracts' | 'evidence' | null>(null)
  const sections = [
    {
      id: 'governance' as const,
      title: 'Governance rhythm',
      count: detail.governance_rules.length,
      icon: <ShieldCheck className="size-4" aria-hidden="true" />,
    },
    {
      id: 'contracts' as const,
      title: 'Role performance contracts',
      count: detail.performance_contracts.length,
      icon: <Users className="size-4" aria-hidden="true" />,
    },
    {
      id: 'evidence' as const,
      title: 'Source material',
      count: detail.evidence.length,
      icon: <FileText className="size-4" aria-hidden="true" />,
    },
  ]
  return (
    <div className="space-y-3">
      {sections.map((section) => (
        <Card key={section.id} className="min-w-0 overflow-hidden p-0" elevation="sm">
          <button
            type="button"
            className="focus-visible:shadow-focus-ring flex min-h-14 w-full min-w-0 items-center justify-between gap-3 p-4 text-left"
            aria-expanded={open === section.id}
            onClick={() => setOpen((current) => (current === section.id ? null : section.id))}
          >
            <span className="flex min-w-0 items-center gap-3">
              <span className="bg-primary-subtle text-primary rounded-control flex size-9 shrink-0 items-center justify-center">
                {section.icon}
              </span>
              <span className="min-w-0">
                <span className="text-label text-text-primary block font-semibold">
                  {section.title}
                </span>
                <span className="text-caption text-text-secondary">{section.count} items</span>
              </span>
            </span>
            {open === section.id ? (
              <ChevronUp className="size-4 shrink-0" aria-hidden="true" />
            ) : (
              <ChevronDown className="size-4 shrink-0" aria-hidden="true" />
            )}
          </button>
          {open === section.id ? (
            <div className="border-border-subtle space-y-2 border-t p-4">
              {section.id === 'governance'
                ? detail.governance_rules.map((item) => (
                    <div
                      key={item.sequence}
                      className="rounded-control bg-surface-muted flex min-w-0 gap-3 p-3"
                    >
                      <StatusChip dense label={String(item.sequence)} tone="primary" />
                      <p className="text-body-sm text-text-secondary min-w-0 break-words">
                        {item.rule}
                      </p>
                    </div>
                  ))
                : null}
              {section.id === 'contracts'
                ? detail.performance_contracts.map((item, index) => (
                    <article
                      key={`${item.role}-${index}`}
                      className="rounded-control bg-surface-muted min-w-0 p-3"
                    >
                      <h3 className="text-label text-text-primary font-semibold break-words">
                        {item.role}
                      </h3>
                      <p className="text-caption text-text-secondary mt-2">Outcome metrics</p>
                      <p className="text-body-sm text-text-secondary mt-0.5 break-words">
                        {item.outcome_metrics}
                      </p>
                      <p className="text-caption text-text-secondary mt-2">
                        Minimum operating standard
                      </p>
                      <p className="text-body-sm text-text-secondary mt-0.5 break-words">
                        {item.minimum_operating_standard}
                      </p>
                    </article>
                  ))
                : null}
              {section.id === 'evidence'
                ? detail.evidence.map((item, index) => (
                    <article
                      key={`${item.title}-${index}`}
                      className="rounded-control bg-surface-muted min-w-0 p-3"
                    >
                      <p className="text-overline text-primary font-semibold uppercase">
                        {item.source}
                      </p>
                      <h3 className="text-label text-text-primary mt-1 font-semibold break-words">
                        {item.title}
                      </h3>
                      <p className="text-body-sm text-text-secondary mt-1 break-words">
                        {item.description}
                      </p>
                      {item.url && item.url !== '#' ? (
                        <a
                          className="text-body-sm text-primary mt-2 inline-flex break-all underline underline-offset-2"
                          href={item.url}
                          target="_blank"
                          rel="noreferrer"
                        >
                          Open source
                        </a>
                      ) : null}
                    </article>
                  ))
                : null}
              {section.count === 0 ? (
                <p className="text-body-sm text-text-secondary">
                  No information is attached to this plan.
                </p>
              ) : null}
            </div>
          ) : null}
        </Card>
      ))}
    </div>
  )
}

export function MarketingTurnaroundPage() {
  const navigate = useNavigate()
  const search = useSearch({ from: '/_protected/marketing/turnaround' }) as TurnaroundSearch
  const queryClient = useQueryClient()
  const sessionQuery = useQuery(authSessionQueryOptions())
  const session = sessionQuery.data
  const userId = session?.user.id ?? 0
  const identity = scopeIdentity(session?.permissions ?? {}, session?.employee.employee_id ?? '')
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
  const branchId = scope ? selectBranch(search.branchId, scope) : null
  const scopeReady = Boolean(scope && (scope.scope === 'company' || branchId !== null))
  const planListQuery = useQuery({
    ...revenueExecutionQueries.plans(userId, identity, branchId),
    enabled: canList && scopeReady,
  })
  const activePlanQuery = useQuery({
    queryKey: [...revenueExecutionQueryKeys.all, userId, identity, 'active-plan-detail', branchId],
    queryFn: ({ signal }) => revenueExecutionApi.activePlan(branchId, signal),
    enabled: Boolean(canView && scopeReady && !canList),
    retry: false,
  })
  const selectedPlan =
    planListQuery.data?.find((plan) => plan.id === search.planId) ??
    planListQuery.data?.find((plan) => plan.status === 'active') ??
    planListQuery.data?.[0] ??
    activePlanQuery.data?.plan
  const detailQuery = useQuery({
    queryKey: selectedPlan
      ? revenueExecutionQueryKeys.plan(userId, identity, selectedPlan.id)
      : [...revenueExecutionQueryKeys.all, userId, identity, 'plan', 0],
    queryFn: ({ signal }) => revenueExecutionApi.plan(selectedPlan!.id, signal),
    enabled: Boolean(canView && canList && selectedPlan),
  })
  const staffQuery = useQuery({
    ...revenueExecutionQueries.staff(userId, identity, branchId),
    enabled: canList && scopeReady,
  })
  const [planDialogOpen, setPlanDialogOpen] = useState(false)
  const [transitionDialog, setTransitionDialog] = useState<{
    action: TurnaroundAction
    transition: 'completed' | 'reopened'
  } | null>(null)
  const [lifecycleDialog, setLifecycleDialog] = useState<'activate' | 'close' | null>(null)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')

  function updateSearch(patch: Partial<TurnaroundSearch>) {
    setNotice('')
    setError('')
    void navigate({
      to: '/marketing/turnaround',
      search: (previous: TurnaroundSearch) => ({ ...previous, ...patch }),
      resetScroll: false,
    })
  }

  async function invalidatePlans(planId?: number) {
    await queryClient.invalidateQueries({
      queryKey: revenueExecutionQueryKeys.plans(userId, identity, branchId),
    })
    if (planId)
      await queryClient.invalidateQueries({
        queryKey: revenueExecutionQueryKeys.plan(userId, identity, planId),
      })
    await queryClient.invalidateQueries({
      queryKey: [
        ...revenueExecutionQueryKeys.all,
        userId,
        identity,
        'active-plan-detail',
        branchId,
      ],
    })
  }

  const createMutation = useMutation({
    mutationFn: revenueExecutionApi.createPlan,
    onSuccess: async (plan) => {
      setPlanDialogOpen(false)
      updateSearch({ planId: plan.id })
      setNotice('The 13-week plan is ready. Review the roadmap and activate it when approved.')
      await invalidatePlans(plan.id)
    },
    onError: (cause) => setError(actionErrorMessage(cause, 'Plan creation failed.')),
  })
  const lifecycleMutation = useMutation({
    mutationFn: (input: { id: number; action: 'activate' | 'close' }) =>
      input.action === 'activate'
        ? revenueExecutionApi.activatePlan(input.id)
        : revenueExecutionApi.closePlan(input.id),
    onSuccess: async (plan, variables) => {
      setLifecycleDialog(null)
      setNotice(
        variables.action === 'activate'
          ? 'Plan activated. Another active plan in this same scope is archived.'
          : 'Plan closed. Its roadmap and history are retained.',
      )
      await invalidatePlans(plan.id)
    },
    onError: (cause) => setError(actionErrorMessage(cause, 'Plan status could not be updated.')),
  })
  const assignMutation = useMutation({
    mutationFn: (input: { id: number; owner_id: number | null }) =>
      revenueExecutionApi.updateTurnaroundAction(input.id, { owner_id: input.owner_id }),
    onSuccess: async () => {
      setNotice('Action owner updated.')
      await invalidatePlans(selectedPlan?.id)
    },
    onError: (cause) => setError(actionErrorMessage(cause, 'The action owner was not updated.')),
  })
  const transitionMutation = useMutation({
    mutationFn: (input: { id: number; transition: 'completed' | 'reopened'; note: string }) =>
      input.transition === 'completed'
        ? revenueExecutionApi.completeTurnaroundAction(input.id, input.note)
        : revenueExecutionApi.reopenTurnaroundAction(input.id, input.note),
    onSuccess: async (_action, variables) => {
      setTransitionDialog(null)
      setNotice(
        variables.transition === 'completed'
          ? 'Roadmap action marked complete.'
          : 'Roadmap action reopened.',
      )
      await invalidatePlans(selectedPlan?.id)
      await queryClient.invalidateQueries({
        queryKey: revenueExecutionQueryKeys.turnaroundHistory(userId, identity, variables.id),
      })
    },
    onError: (cause) => setError(actionErrorMessage(cause, 'The roadmap action was not updated.')),
  })

  const branchOptions: DropdownSelectOption[] = [
    ...(scope?.scope === 'company'
      ? [
          {
            value: 'company',
            label: 'Company plan',
            description: 'Company-level plan only; branch plans remain separate.',
          },
        ]
      : []),
    ...(scope?.branches ?? []).map((branch) => ({
      value: String(branch.id),
      label: branch.branch_name,
      description: branch.branch_id,
    })),
  ]
  const selectedScope = branchId === null ? 'company' : String(branchId)
  const branchName =
    branchId === null
      ? 'Company scope'
      : (scope?.branches.find((branch) => branch.id === branchId)?.branch_name ?? 'Selected branch')
  const planOptions: DropdownSelectOption[] = (planListQuery.data ?? []).map((plan) => ({
    value: String(plan.id),
    label: plan.name,
    description: `${plan.status} · ${plan.completion_pct}% complete`,
  }))
  const staffOptions: DropdownSelectOption[] = (staffQuery.data ?? []).map((staff) => ({
    value: String(staff.id),
    label: staff.name,
    description: [staff.role_name, staff.branch_name ?? 'Company-wide'].filter(Boolean).join(' · '),
  }))
  const detail = canList ? detailQuery.data : activePlanQuery.data
  const detailPending = canList ? detailQuery.isPending : activePlanQuery.isPending
  const detailError = canList ? detailQuery.error : activePlanQuery.error
  const detailIsError = canList ? detailQuery.isError : activePlanQuery.isError
  const planListPending = canList ? planListQuery.isPending : activePlanQuery.isPending
  const planListError = canList
    ? planListQuery.isError
    : Boolean(
        activePlanQuery.isError &&
        !(activePlanQuery.error instanceof ApiError && activePlanQuery.error.status === 404),
      )
  const noPlanInScope = canList
    ? !planListPending && !planListQuery.isError && !selectedPlan
    : !activePlanQuery.isPending &&
      !activePlanQuery.data &&
      activePlanQuery.isError &&
      activePlanQuery.error instanceof ApiError &&
      activePlanQuery.error.status === 404
  const retryDetail = () => {
    if (canList) void detailQuery.refetch()
    else void activePlanQuery.refetch()
  }
  const actions = detail?.roadmap.flatMap((phase) => phase.actions) ?? []

  async function downloadPlan() {
    if (!selectedPlan) return
    setError('')
    try {
      const response = await revenueExecutionApi.exportPlan(selectedPlan.id)
      const blob = new Blob([response.data], {
        type: response.headers.get('content-type') ?? 'text/csv;charset=utf-8',
      })
      const url = URL.createObjectURL(blob)
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = `${selectedPlan.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-13-week-plan.csv`
      anchor.click()
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch (cause) {
      setError(actionErrorMessage(cause, 'Plan export failed.'))
    }
  }

  return (
    <PageLayout
      title="13-week turnaround"
      subtitle="A governed recovery roadmap with clear ownership, completion evidence, and a separate plan for each company or branch scope."
      leading={
        <span className="bg-primary-subtle text-primary rounded-control flex size-11 items-center justify-center">
          <Target className="size-5" aria-hidden="true" />
        </span>
      }
      actionsInline
      actions={
        <div className="flex flex-wrap gap-2">
          {selectedPlan ? (
            <Button
              variant="outline"
              size="sm"
              aria-label="Export turnaround plan"
              className="max-[480px]:text-caption max-[480px]:min-h-9 max-[480px]:px-3 max-[361px]:size-9 max-[361px]:px-0"
              onClick={() => void downloadPlan()}
              leadingIcon={<ArrowDownToLine className="size-4" aria-hidden="true" />}
            >
              <ResponsivePageActionLabel full="Export plan" compact="Export" />
            </Button>
          ) : null}
          {canCreate ? (
            <Button
              size="sm"
              aria-label="Create turnaround plan"
              className="max-[480px]:text-caption max-[480px]:min-h-9 max-[480px]:px-3 max-[361px]:size-9 max-[361px]:px-0"
              onClick={() => setPlanDialogOpen(true)}
              leadingIcon={<Plus className="size-4" aria-hidden="true" />}
            >
              <ResponsivePageActionLabel full="New plan" compact="New" />
            </Button>
          ) : null}
        </div>
      }
    >
      {sessionQuery.isPending || scopeQuery.isPending ? <Skeleton className="h-32" /> : null}
      {sessionQuery.isError || scopeQuery.isError ? (
        <Card className="tablet:p-6 p-4" elevation="sm">
          <ErrorState
            title="Turnaround plans could not load"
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
            className="tablet:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)_auto] tablet:items-end tablet:p-5 grid min-w-0 grid-cols-1 gap-4 p-4"
            elevation="sm"
          >
            {branchOptions.length > 1 ? (
              <FormControl
                id="turnaround-scope"
                label="Plan scope"
                description="Plans are never combined across branches."
              >
                <DropdownSelect
                  value={selectedScope}
                  options={branchOptions}
                  onChange={(value) => updateSearch({ branchId: value, planId: 0 })}
                />
              </FormControl>
            ) : (
              <div>
                <p className="text-overline text-text-secondary tracking-wide uppercase">
                  Plan scope
                </p>
                <p className="text-label text-text-primary mt-1 font-semibold">{branchName}</p>
                <p className="text-caption text-text-secondary mt-0.5">
                  One company or branch plan at a time
                </p>
              </div>
            )}
            <FormControl id="turnaround-plan-selector" label="13-week plan">
              {planListError ? (
                <SectionErrorState
                  description="Plans in this scope could not be loaded."
                  error={canList ? planListQuery.error : activePlanQuery.error}
                  onRetry={() => {
                    if (canList) void planListQuery.refetch()
                    else void activePlanQuery.refetch()
                  }}
                />
              ) : canList && planOptions.length ? (
                <DropdownSelect
                  value={selectedPlan ? String(selectedPlan.id) : ''}
                  options={planOptions}
                  onChange={(value) => updateSearch({ planId: Number(value) })}
                  searchable
                  searchPlaceholder="Find a plan"
                />
              ) : !canList && activePlanQuery.isPending ? (
                <Skeleton className="h-11" />
              ) : !canList && selectedPlan ? (
                <div className="rounded-control border-border-subtle bg-surface-muted text-body-sm text-text-primary flex min-h-11 min-w-0 items-center border px-3 font-medium break-words">
                  {selectedPlan.name} · Active
                </div>
              ) : (
                <div className="rounded-control border-border-subtle bg-surface-muted text-body-sm text-text-secondary flex min-h-11 items-center border px-3">
                  {canList ? 'No plans exist in this scope yet.' : 'No active plan in this scope.'}
                </div>
              )}
            </FormControl>
            <div className="flex flex-wrap gap-2">
              {selectedPlan && canUpdate ? (
                selectedPlan.status === 'active' ? (
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={lifecycleMutation.isPending}
                    onClick={() => setLifecycleDialog('close')}
                  >
                    Close plan
                  </Button>
                ) : selectedPlan.status !== 'closed' ? (
                  <Button
                    size="sm"
                    disabled={lifecycleMutation.isPending}
                    onClick={() => setLifecycleDialog('activate')}
                  >
                    Activate plan
                  </Button>
                ) : null
              ) : null}
            </div>
          </Card>

          {notice ? (
            <Alert tone="success" role="status">
              {notice}
            </Alert>
          ) : null}
          {error ? (
            <Alert tone="danger" role="alert" title="Could not complete the change">
              {error}
            </Alert>
          ) : null}
          {planListPending ? (
            <div className="space-y-4">
              <Skeleton className="h-36" />
              <Skeleton className="h-72" />
            </div>
          ) : null}
          {noPlanInScope ? (
            <Card className="tablet:p-6 p-4" elevation="sm">
              <EmptyState
                title="No turnaround plan in this scope"
                description="Create a 13-week plan to seed its fixed roadmap. Company and branch plans remain independent."
                icon={<CalendarRange className="size-6" aria-hidden="true" />}
                action={
                  canCreate ? (
                    <Button
                      onClick={() => setPlanDialogOpen(true)}
                      leadingIcon={<Plus className="size-4" aria-hidden="true" />}
                    >
                      Create first plan
                    </Button>
                  ) : undefined
                }
              />
            </Card>
          ) : null}
          {detailIsError && !(detailError instanceof ApiError && detailError.status === 404) ? (
            <Card className="p-4" elevation="sm">
              <SectionErrorState
                description="This plan detail could not be loaded."
                error={detailError}
                onRetry={retryDetail}
              />
            </Card>
          ) : null}
          {detailPending && selectedPlan ? (
            <div className="space-y-4">
              <Skeleton className="h-48" />
              <Skeleton className="h-64" />
            </div>
          ) : null}

          {detail ? (
            <>
              <Card
                className="from-primary-subtle/80 to-surface tablet:p-6 min-w-0 bg-gradient-to-r p-4"
                elevation="sm"
              >
                <div className="tablet:grid-cols-[minmax(0,1fr)_minmax(16rem,20rem)] tablet:items-center tablet:gap-6 grid min-w-0 grid-cols-1 gap-4">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-overline text-primary font-semibold tracking-wide uppercase">
                        Revenue execution · {branchName}
                      </p>
                      <StatusChip
                        dense
                        label={detail.plan.status}
                        tone={
                          detail.plan.status === 'active'
                            ? 'success'
                            : detail.plan.status === 'draft'
                              ? 'warning'
                              : 'neutral'
                        }
                      />
                    </div>
                    <h2 className="text-h2 text-text-primary mt-2 font-semibold break-words">
                      {detail.plan.name}
                    </h2>
                    <div className="text-body-sm text-text-secondary mt-2 flex min-w-0 flex-wrap gap-x-4 gap-y-1">
                      <span>
                        {humanDate(detail.plan.start_date)} – {humanDate(detail.plan.end_date)}
                      </span>
                      <span>Owner: {detail.plan.primary_owner_name ?? 'Not assigned'}</span>
                    </div>
                  </div>
                  <div className="rounded-control border-border-subtle bg-surface/80 tablet:max-w-xs tablet:p-4 min-w-0 border p-3">
                    <div className="mb-1.5 flex justify-between gap-3">
                      <span className="text-caption text-text-secondary">Roadmap progress</span>
                      <span className="text-caption text-text-primary font-semibold tabular-nums">
                        {detail.plan.completed_actions} / {detail.plan.total_actions}
                      </span>
                    </div>
                    <ProgressBar
                      value={detail.plan.completion_pct}
                      label="13-week turnaround completion"
                      valueText={`${detail.plan.completion_pct}% complete`}
                    />
                    <p className="text-caption text-text-secondary mt-2">
                      {detail.plan.completion_pct}% complete
                    </p>
                  </div>
                </div>
              </Card>

              <section
                aria-label="Turnaround plan summary"
                className="phone:grid-cols-2 wide:grid-cols-4 grid min-w-0 gap-3"
              >
                <MarketingMetricCard
                  label="Actions completed"
                  value={`${detail.plan.completed_actions} / ${detail.plan.total_actions}`}
                  detail="Fixed 13-action roadmap"
                  icon={<Check className="size-5" aria-hidden="true" />}
                />
                <MarketingMetricCard
                  label="Open actions"
                  value={String(detail.plan.open_actions)}
                  detail="Work remaining in this plan"
                  icon={<ClipboardCheck className="size-5" aria-hidden="true" />}
                />
                <MarketingMetricCard
                  label="Current phase"
                  value={phaseTitle(detail.plan.current_phase)}
                  detail="Based on plan start date"
                  icon={<CalendarRange className="size-5" aria-hidden="true" />}
                />
                <MarketingMetricCard
                  label="Plan owner"
                  value={detail.plan.primary_owner_name ?? 'Unassigned'}
                  detail="Primary plan accountability"
                  icon={<Users className="size-5" aria-hidden="true" />}
                />
              </section>

              <section className="space-y-4" aria-labelledby="turnaround-roadmap-title">
                <div className="flex min-w-0 flex-wrap items-end justify-between gap-2">
                  <div>
                    <h2
                      id="turnaround-roadmap-title"
                      className="text-h3 text-text-primary font-semibold"
                    >
                      13-week roadmap
                    </h2>
                    <p className="text-body-sm text-text-secondary mt-1">
                      Actions stay fixed. Staff ownership and completion are managed here.
                    </p>
                  </div>
                  <StatusChip
                    dense
                    label={`${actions.length} of 13 actions`}
                    tone={actions.length === 13 ? 'success' : 'warning'}
                  />
                </div>
                {PHASES.map((phase) => {
                  const phaseData = detail.roadmap.find((item) => item.phase === phase.id)
                  const phaseActions = phaseData?.actions ?? []
                  const completed = phaseActions.filter(
                    (item) => item.status === 'completed',
                  ).length
                  return (
                    <Card key={phase.id} className="min-w-0 overflow-hidden p-0" elevation="sm">
                      <div className="from-surface-muted to-surface border-border-subtle tablet:p-5 flex min-w-0 flex-wrap items-center justify-between gap-3 border-b bg-gradient-to-r p-4">
                        <div className="flex min-w-0 items-start gap-3">
                          <span
                            className={`rounded-control mt-0.5 size-2.5 shrink-0 ${phase.id === 'stabilise' ? 'bg-danger' : phase.id === 'standardise' ? 'bg-warning' : 'bg-success'}`}
                          />
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="text-h3 text-text-primary font-semibold">
                                {phaseData?.title ?? phase.title}
                              </h3>
                              <StatusChip
                                dense
                                label={phaseData?.period ?? phase.period}
                                tone={phase.tone}
                              />
                            </div>
                            <p className="text-caption text-text-secondary mt-1">{phase.copy}</p>
                          </div>
                        </div>
                        <div className="min-w-36">
                          <div className="mb-1 flex justify-between gap-2">
                            <span className="text-caption text-text-secondary">Phase progress</span>
                            <span className="text-caption text-text-primary font-semibold">
                              {completed}/{phaseActions.length}
                            </span>
                          </div>
                          <ProgressBar
                            value={phaseData?.completion_pct ?? 0}
                            label={`${phase.title} completion`}
                          />
                        </div>
                      </div>
                      <div className="tablet:p-4 space-y-3 p-3">
                        {phaseActions.length ? (
                          phaseActions.map((action) => (
                            <RoadmapActionCard
                              key={action.id}
                              action={action}
                              staffOptions={staffOptions}
                              canUpdate={canUpdate}
                              canComplete={canComplete}
                              userId={userId}
                              identity={identity}
                              busy={assignMutation.isPending || transitionMutation.isPending}
                              onAssign={(ownerId) =>
                                assignMutation.mutate({ id: action.id, owner_id: ownerId })
                              }
                              onTransition={(transition) =>
                                setTransitionDialog({ action, transition })
                              }
                            />
                          ))
                        ) : (
                          <EmptyState
                            className="min-h-32"
                            title="No actions in this phase"
                            description="This plan was returned without the expected phase actions. Ask an administrator to check the fixed roadmap seed."
                          />
                        )}
                      </div>
                    </Card>
                  )
                })}
              </section>

              <section className="space-y-3" aria-labelledby="turnaround-support-title">
                <div>
                  <h2
                    id="turnaround-support-title"
                    className="text-h3 text-text-primary font-semibold"
                  >
                    Plan reference
                  </h2>
                  <p className="text-body-sm text-text-secondary mt-1">
                    Governance, operating standards, and source information for this plan.
                  </p>
                </div>
                {detail.kpis.length ? (
                  <Card
                    className="phone:grid-cols-2 desktop:grid-cols-4 tablet:p-5 grid min-w-0 gap-3 p-4"
                    elevation="sm"
                  >
                    {detail.kpis.map((kpi, index) => (
                      <div
                        key={`${kpi.label}-${index}`}
                        className="rounded-control bg-surface-muted min-w-0 p-3"
                      >
                        <p className="text-caption text-text-secondary break-words">{kpi.label}</p>
                        <p className="text-h3 text-text-primary mt-1 font-semibold break-words">
                          {kpi.value}
                        </p>
                        <p className="text-caption text-text-muted mt-1 break-words">{kpi.foot}</p>
                      </div>
                    ))}
                  </Card>
                ) : null}
                <DetailSections detail={detail} />
              </section>
            </>
          ) : null}
        </div>
      ) : null}

      {planDialogOpen && scope ? (
        <PlanFormDialog
          scope={scope}
          branchId={branchId}
          staffOptions={staffOptions}
          saving={createMutation.isPending}
          onOpenChange={setPlanDialogOpen}
          onCreate={(input) => createMutation.mutateAsync(input)}
        />
      ) : null}
      {transitionDialog ? (
        <TransitionDialog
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
      {lifecycleDialog && selectedPlan ? (
        <PlanLifecycleDialog
          plan={selectedPlan}
          action={lifecycleDialog}
          saving={lifecycleMutation.isPending}
          onOpenChange={(open) => {
            if (!open) setLifecycleDialog(null)
          }}
          onConfirm={() =>
            lifecycleMutation.mutate({ id: selectedPlan.id, action: lifecycleDialog })
          }
        />
      ) : null}
    </PageLayout>
  )
}
