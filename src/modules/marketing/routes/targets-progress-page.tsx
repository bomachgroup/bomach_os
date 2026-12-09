import { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate, useSearch } from '@tanstack/react-router'
import {
  ArrowRight,
  CalendarDays,
  ListChecks,
  Plus,
  Search,
  Target,
  TrendingUp,
} from 'lucide-react'

import { authSessionQueryOptions, hasPermission } from '@/shared/auth/session'
import { Alert } from '@/shared/ui/alert'
import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'
import { DatePickerField } from '@/shared/ui/date-picker-field'
import { DropdownSelect } from '@/shared/ui/dropdown-select'
import { EmptyState, ErrorState, Skeleton } from '@/shared/ui/feedback-states'
import { FormControl, TextInput } from '@/shared/ui/form-control'
import { PageLayout } from '@/shared/ui/page-layout'
import { ResponsivePageActionLabel } from '@/shared/ui/page-header'
import { ProgressBar } from '@/shared/ui/progress-bar'
import { StatusChip, type StatusTone } from '@/shared/ui/status-chip'

import {
  marketingPerformanceApi,
  type RevenueKeyResultDto,
  type RevenueKeyResultInput,
  type RevenueObjectiveDto,
  type RevenueObjectiveInput,
} from '../features/performance/performance.api'
import {
  marketingPerformanceQueryKeys,
  marketingPerformanceQueries,
} from '../features/performance/performance.queries'
import type { MarketingTargetsSearch } from '../features/performance/performance.search'
import { MarketingMetricCard } from '../shared/marketing-metric-card'
import { KeyResultFormDialog } from './key-result-form-dialog'
import { ObjectiveFormDialog } from './objective-form-dialog'

type ObjectiveDialog = { mode: 'create' } | { mode: 'edit'; objective: RevenueObjectiveDto }
type KeyResultDialog = { objective: RevenueObjectiveDto; item: RevenueKeyResultDto | null }

function localDate(value: Date): string {
  const year = value.getFullYear()
  const month = String(value.getMonth() + 1).padStart(2, '0')
  const day = String(value.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function currentPeriod(): { periodStart: string; periodEnd: string } {
  const now = new Date()
  return {
    periodStart: localDate(new Date(now.getFullYear(), now.getMonth(), 1)),
    periodEnd: localDate(now),
  }
}

function amount(value: string | number | undefined): string {
  const parsed = Number(value)
  return Number.isFinite(parsed)
    ? new Intl.NumberFormat('en-NG', { maximumFractionDigits: 2 }).format(parsed)
    : '—'
}

function percent(value: string | number | undefined): number | null {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? Math.min(100, Math.max(0, parsed)) : null
}

function statusTone(status: string | undefined): StatusTone {
  if (status === 'on_track' || status === 'completed') return 'success'
  if (status === 'at_risk') return 'warning'
  if (status === 'off_track') return 'danger'
  return 'neutral'
}

function statusLabel(status: string | undefined): string {
  if (!status) return 'Not rated'
  return status.replaceAll('_', ' ').replace(/\b\w/g, (character) => character.toUpperCase())
}

function dateLabel(start?: string, end?: string): string {
  if (!start || !end) return 'Period dates unavailable'
  const format = (value: string) => {
    const date = new Date(`${value.slice(0, 10)}T00:00:00`)
    return Number.isNaN(date.getTime())
      ? value
      : new Intl.DateTimeFormat('en-NG', {
          day: 'numeric',
          month: 'short',
          year: 'numeric',
        }).format(date)
  }
  return `${format(start)} – ${format(end)}`
}

function scopeKey(permissions: Record<string, string[]>, employeeId: string): string {
  const permissionSignature = Object.entries(permissions)
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([resource, actions]) => `${resource}:${[...actions].sort().join(',')}`)
    .join('|')
  return `${employeeId}:${permissionSignature}`
}

function ObjectiveCard({
  objective,
  canCreate,
  canUpdate,
  onEdit,
  onAddKeyResult,
  onEditKeyResult,
}: {
  objective: RevenueObjectiveDto
  canCreate: boolean
  canUpdate: boolean
  onEdit: () => void
  onAddKeyResult: () => void
  onEditKeyResult: (item: RevenueKeyResultDto) => void
}) {
  const progress = percent(objective.progress_percentage)
  const status = objective.track_status ?? objective.status
  return (
    <Card className="tablet:p-5 min-w-0 space-y-4 p-4" elevation="sm">
      <div className="flex min-w-0 flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <h3 className="text-h3 text-text-primary min-w-0 font-semibold break-words">
              {objective.title}
            </h3>
            <StatusChip dense label={statusLabel(status)} tone={statusTone(status)} />
          </div>
          <p className="text-caption text-text-secondary mt-1 flex items-center gap-1.5">
            <CalendarDays className="size-3.5 shrink-0" aria-hidden="true" />
            {dateLabel(objective.period_start, objective.period_end)}
          </p>
          {objective.description ? (
            <p className="text-body-sm text-text-secondary mt-3 whitespace-pre-line">
              {objective.description}
            </p>
          ) : null}
        </div>
        {canUpdate ? (
          <Button
            variant="outline"
            size="sm"
            onClick={onEdit}
            aria-label={`Edit ${objective.title}`}
          >
            Edit objective
          </Button>
        ) : null}
      </div>

      <div className="rounded-control bg-surface-muted min-w-0 p-3.5">
        <div className="mb-2 flex items-center justify-between gap-3">
          <span className="text-label text-text-primary font-semibold">Objective progress</span>
          <span className="text-label text-text-primary shrink-0 font-semibold tabular-nums">
            {progress === null ? '—' : `${Math.round(progress)}%`}
          </span>
        </div>
        <ProgressBar
          value={progress}
          label={`${objective.title} progress`}
          valueText={progress === null ? 'Progress unavailable' : `${progress}% achieved`}
        />
      </div>

      <section aria-label={`Key results for ${objective.title}`} className="min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="text-label text-text-primary font-semibold">Key results</h4>
            <p className="text-caption text-text-secondary mt-0.5">
              {objective.key_results.length}{' '}
              {objective.key_results.length === 1 ? 'measure' : 'measures'} contributing to this
              objective.
            </p>
          </div>
          {canCreate ? (
            <Button
              variant="ghost"
              size="sm"
              onClick={onAddKeyResult}
              leadingIcon={<Plus className="size-4" aria-hidden="true" />}
            >
              Add key result
            </Button>
          ) : null}
        </div>
        {objective.key_results.length ? (
          <ul className="divide-border-subtle rounded-control border-border-subtle mt-3 divide-y border">
            {objective.key_results.map((item) => {
              const itemProgress = percent(item.progress_percentage)
              const itemStatus = item.track_status ?? item.status
              const linked = item.progress_mode && item.progress_mode !== 'manual'
              const target = item.effective_target_value ?? item.target_value
              const actual = item.effective_actual_value ?? item.actual_value
              return (
                <li
                  key={item.id}
                  className="first:rounded-t-control last:rounded-b-control min-w-0 p-3.5"
                >
                  <div className="flex min-w-0 flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex min-w-0 flex-wrap items-center gap-2">
                        <p className="text-label text-text-primary min-w-0 font-semibold break-words">
                          {item.title}
                        </p>
                        <StatusChip
                          dense
                          label={statusLabel(itemStatus)}
                          tone={statusTone(itemStatus)}
                        />
                        {linked ? <StatusChip dense label="Linked measure" tone="info" /> : null}
                      </div>
                      <p className="text-caption text-text-secondary mt-1">
                        {amount(actual)}
                        {item.unit ? ` ${item.unit}` : ''} of {amount(target)}
                        {item.unit ? ` ${item.unit}` : ''}
                      </p>
                      <ProgressBar
                        className="mt-2 max-w-xl"
                        value={itemProgress}
                        label={`${item.title} progress`}
                        valueText={
                          itemProgress === null
                            ? 'Progress unavailable'
                            : `${itemProgress}% achieved`
                        }
                      />
                    </div>
                    {canUpdate ? (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => onEditKeyResult(item)}
                        aria-label={`Edit ${item.title}`}
                      >
                        Edit
                      </Button>
                    ) : null}
                  </div>
                </li>
              )
            })}
          </ul>
        ) : (
          <div className="rounded-control border-border-strong mt-3 border border-dashed px-4 py-5">
            <p className="text-body-sm text-text-secondary">No key results have been added yet.</p>
          </div>
        )}
      </section>
    </Card>
  )
}

export function MarketingTargetsProgressPage() {
  const navigate = useNavigate()
  const search = useSearch({ from: '/_protected/marketing/okrs' }) as MarketingTargetsSearch
  const sessionQuery = useQuery(authSessionQueryOptions())
  const queryClient = useQueryClient()
  const session = sessionQuery.data
  const permissions = session?.permissions ?? {}
  const canView = Boolean(session && hasPermission(permissions, 'revenue_execution', 'view'))
  const canCreate = Boolean(session && hasPermission(permissions, 'revenue_execution', 'create'))
  const canUpdate = Boolean(session && hasPermission(permissions, 'revenue_execution', 'update'))
  const userId = session?.user.id ?? 0
  const scope = scopeKey(permissions, session?.employee.employee_id ?? '')
  const current = currentPeriod()
  const periodStart = search.periodStart || current.periodStart
  const periodEnd = search.periodEnd || current.periodEnd
  const invalidRange = periodStart > periodEnd
  const params = { period_start: periodStart, period_end: periodEnd }
  const objectivesQuery = useQuery({
    ...marketingPerformanceQueries.objectives(userId, scope, params),
    enabled: canView && !invalidRange,
  })
  const [objectiveDialog, setObjectiveDialog] = useState<ObjectiveDialog | null>(null)
  const [keyResultDialog, setKeyResultDialog] = useState<KeyResultDialog | null>(null)
  const [successMessage, setSuccessMessage] = useState('')

  const invalidateObjectives = async () => {
    await queryClient.invalidateQueries({
      queryKey: [...marketingPerformanceQueryKeys.scoped(userId, scope), 'objectives'],
    })
  }

  const objectiveMutation = useMutation({
    mutationFn: (variables: { id?: number; input: RevenueObjectiveInput }) =>
      variables.id
        ? marketingPerformanceApi.updateObjective(variables.id, variables.input)
        : marketingPerformanceApi.createObjective(variables.input),
    onSuccess: async (_result, variables) => {
      await invalidateObjectives()
      setObjectiveDialog(null)
      setSuccessMessage(variables.id ? 'Revenue objective updated.' : 'Revenue objective created.')
    },
  })
  const keyResultMutation = useMutation({
    mutationFn: (variables: {
      objectiveId: number
      itemId?: number
      input: RevenueKeyResultInput
    }) =>
      variables.itemId
        ? marketingPerformanceApi.updateKeyResult(variables.itemId, variables.input)
        : marketingPerformanceApi.createKeyResult(variables.objectiveId, variables.input),
    onSuccess: async (_result, variables) => {
      await invalidateObjectives()
      setKeyResultDialog(null)
      setSuccessMessage(variables.itemId ? 'Key result updated.' : 'Key result added.')
    },
  })

  const objectives = useMemo(
    () => objectivesQuery.data?.objectives ?? [],
    [objectivesQuery.data?.objectives],
  )
  const visibleObjectives = useMemo(() => {
    const query = search.q.toLocaleLowerCase()
    return objectives.filter((objective) => {
      const status = objective.track_status ?? objective.status ?? ''
      const matchesStatus = search.status === 'all' || status === search.status
      const matchesQuery =
        !query ||
        `${objective.title} ${objective.description ?? ''}`.toLocaleLowerCase().includes(query)
      return matchesStatus && matchesQuery
    })
  }, [objectives, search.q, search.status])
  const keyResultCount = objectives.reduce(
    (total, objective) => total + objective.key_results.length,
    0,
  )
  const averageProgress = objectives.length
    ? Math.round(
        objectives.reduce(
          (total, objective) => total + (Number(objective.progress_percentage) || 0),
          0,
        ) / objectives.length,
      )
    : null

  function updateSearch(patch: Partial<MarketingTargetsSearch>) {
    setSuccessMessage('')
    void navigate({
      to: '/marketing/okrs',
      search: (previous: MarketingTargetsSearch) => ({ ...previous, ...patch }),
      resetScroll: false,
    })
  }

  function updateObjective(input: RevenueObjectiveInput) {
    if (objectiveDialog?.mode === 'edit') {
      return objectiveMutation.mutateAsync({ id: objectiveDialog.objective.id, input })
    }
    return objectiveMutation.mutateAsync({ input })
  }

  function updateKeyResult(input: RevenueKeyResultInput) {
    if (!keyResultDialog) return Promise.resolve()
    return keyResultMutation.mutateAsync({
      objectiveId: keyResultDialog.objective.id,
      itemId: keyResultDialog.item?.id,
      input,
    })
  }

  return (
    <PageLayout
      title="Targets & progress"
      subtitle="Set company revenue objectives and track the key results that move them forward."
      leading={<Target className="text-nav-area-marketing size-5" aria-hidden="true" />}
      actionsInline
      actions={
        canCreate ? (
          <Button
            aria-label="Create objective"
            size="sm"
            className="max-[480px]:text-caption max-[480px]:min-h-9 max-[480px]:px-3 max-[361px]:size-9 max-[361px]:px-0"
            onClick={() => {
              setSuccessMessage('')
              setObjectiveDialog({ mode: 'create' })
            }}
            leadingIcon={<Plus className="size-4" aria-hidden="true" />}
          >
            <ResponsivePageActionLabel full="Create objective" compact="Create" />
          </Button>
        ) : undefined
      }
    >
      <div className="space-y-5">
        {!session && sessionQuery.isError ? (
          <ErrorState
            title="Your access could not be checked"
            description="Retry loading your session before opening revenue objectives."
            action={
              <Button variant="outline" onClick={() => void sessionQuery.refetch()}>
                Try again
              </Button>
            }
            error={sessionQuery.error}
          />
        ) : !session || sessionQuery.isPending ? (
          <div className="space-y-4">
            <Skeleton variant="card" />
            <Skeleton variant="card" />
          </div>
        ) : !canView ? (
          <ErrorState
            title="Revenue objectives are unavailable"
            description="Your role does not have permission to view Marketing & Sales revenue objectives."
          />
        ) : (
          <>
            <Card className="tablet:p-5 space-y-4 p-4" elevation="sm">
              <div className="flex min-w-0 flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-overline text-nav-area-marketing font-semibold">
                    Marketing &amp; Sales
                  </p>
                  <h2 className="text-h2 text-text-primary mt-1 font-semibold">
                    Revenue objectives
                  </h2>
                </div>
              </div>
              <div className="tablet:grid-cols-2 desktop:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(12rem,0.75fr)] grid min-w-0 items-end gap-3">
                <label
                  htmlFor="revenue-objective-search"
                  className="text-control-label text-text-secondary block min-w-0 space-y-1.5 font-bold"
                >
                  Search objectives
                  <span className="relative block">
                    <Search
                      className="text-text-muted absolute top-1/2 left-3 size-4 -translate-y-1/2"
                      aria-hidden="true"
                    />
                    <TextInput
                      id="revenue-objective-search"
                      type="search"
                      maxLength={120}
                      className="pl-9"
                      placeholder="Title or description"
                      value={search.q}
                      onChange={(event) => updateSearch({ q: event.currentTarget.value })}
                    />
                  </span>
                </label>
                <FormControl
                  id="revenue-objective-period-start"
                  label="Period starts"
                  className="min-w-0"
                >
                  <DatePickerField
                    value={periodStart}
                    max={periodEnd || undefined}
                    clearable
                    onValueChange={(periodStart) => updateSearch({ periodStart })}
                  />
                </FormControl>
                <FormControl
                  id="revenue-objective-period-end"
                  label="Period ends"
                  className="min-w-0"
                >
                  <DatePickerField
                    value={periodEnd}
                    min={periodStart || undefined}
                    clearable
                    onValueChange={(periodEnd) => updateSearch({ periodEnd })}
                  />
                </FormControl>
                <DropdownSelect
                  label="Progress status"
                  value={search.status}
                  options={[
                    { value: 'all', label: 'All statuses' },
                    { value: 'on_track', label: 'On track' },
                    { value: 'at_risk', label: 'At risk' },
                    { value: 'off_track', label: 'Off track' },
                    { value: 'completed', label: 'Completed' },
                  ]}
                  onChange={(status) =>
                    updateSearch({ status: status as MarketingTargetsSearch['status'] })
                  }
                />
              </div>
            </Card>

            <div
              className="tablet:grid-cols-3 grid min-w-0 gap-3"
              aria-label="Revenue objective summary"
              aria-live="polite"
            >
              <MarketingMetricCard
                label="Revenue objectives"
                value={objectives.length.toLocaleString('en-NG')}
                detail="For the selected period."
                icon={<Target className="size-5" aria-hidden="true" />}
              />
              <MarketingMetricCard
                label="Key results"
                value={keyResultCount.toLocaleString('en-NG')}
                detail="Across these revenue objectives."
                icon={<ListChecks className="size-5" aria-hidden="true" />}
              />
              <MarketingMetricCard
                label="Average progress"
                value={averageProgress === null ? '—' : `${averageProgress}%`}
                detail={
                  averageProgress === null
                    ? 'No objectives in the selected period.'
                    : 'Across revenue objectives in this period.'
                }
                icon={<TrendingUp className="size-5" aria-hidden="true" />}
              />
            </div>

            {successMessage ? (
              <Alert tone="success" role="status">
                {successMessage}
              </Alert>
            ) : null}
            {invalidRange ? (
              <Alert tone="danger" role="alert" title="Choose a valid period">
                The start date must be on or before the end date.
              </Alert>
            ) : null}
            {objectivesQuery.isError && !objectivesQuery.data ? (
              <ErrorState
                title="Revenue objectives could not load"
                description="The revenue objective list is unavailable right now. Retry to try again."
                error={objectivesQuery.error}
                action={
                  <Button variant="outline" onClick={() => void objectivesQuery.refetch()}>
                    Try again
                  </Button>
                }
              />
            ) : null}
            {objectivesQuery.isError && objectivesQuery.data ? (
              <Alert tone="warning" role="status" title="Showing saved results">
                The latest refresh failed. These objectives may be out of date.{' '}
                <Button variant="ghost" size="sm" onClick={() => void objectivesQuery.refetch()}>
                  Retry
                </Button>
              </Alert>
            ) : null}
            {objectivesQuery.isPending && !invalidRange ? (
              <div className="space-y-4" aria-label="Loading revenue objectives" aria-busy="true">
                <Skeleton variant="card" />
                <Skeleton variant="card" />
              </div>
            ) : !invalidRange && objectivesQuery.data && visibleObjectives.length ? (
              <div className="space-y-4">
                {objectivesQuery.isFetching ? (
                  <p className="text-caption text-text-muted" role="status">
                    Updating objectives…
                  </p>
                ) : null}
                {visibleObjectives.map((objective) => (
                  <ObjectiveCard
                    key={objective.id}
                    objective={objective}
                    canCreate={canCreate}
                    canUpdate={canUpdate}
                    onEdit={() => {
                      setSuccessMessage('')
                      setObjectiveDialog({ mode: 'edit', objective })
                    }}
                    onAddKeyResult={() => {
                      setSuccessMessage('')
                      setKeyResultDialog({ objective, item: null })
                    }}
                    onEditKeyResult={(item) => {
                      setSuccessMessage('')
                      setKeyResultDialog({ objective, item })
                    }}
                  />
                ))}
              </div>
            ) : null}
            {!invalidRange &&
            objectivesQuery.data &&
            !objectivesQuery.isPending &&
            visibleObjectives.length === 0 ? (
              objectives.length ? (
                <EmptyState
                  title="No objectives match these filters"
                  description="Try a different search or progress status."
                  action={
                    <Button
                      variant="outline"
                      onClick={() => updateSearch({ q: '', status: 'all' })}
                    >
                      Clear filters
                    </Button>
                  }
                />
              ) : (
                <EmptyState
                  title="No revenue objectives for this period"
                  description="Create an objective to give the team a shared revenue outcome and measurable key results."
                  action={
                    canCreate ? (
                      <Button
                        onClick={() => setObjectiveDialog({ mode: 'create' })}
                        leadingIcon={<Plus className="size-4" aria-hidden="true" />}
                      >
                        Create objective
                      </Button>
                    ) : undefined
                  }
                />
              )
            ) : null}
            <Card
              className="flex min-w-0 flex-wrap items-center justify-between gap-3 p-4"
              elevation="sm"
            >
              <div>
                <p className="text-label text-text-primary font-semibold">
                  Review the current pipeline
                </p>
                <p className="text-caption text-text-secondary mt-0.5">
                  Compare active opportunities with the selected period target.
                </p>
              </div>
              <Link
                to="/marketing/forecast"
                className="text-label text-nav-area-marketing focus-visible:shadow-focus-ring rounded-control inline-flex min-h-10 items-center gap-2 font-semibold focus-visible:outline-none"
              >
                Revenue forecast <ArrowRight className="size-4" aria-hidden="true" />
              </Link>
            </Card>
          </>
        )}
      </div>
      {objectiveDialog ? (
        <ObjectiveFormDialog
          key={`${objectiveDialog.mode}-${objectiveDialog.mode === 'edit' ? objectiveDialog.objective.id : 'new'}`}
          open
          objective={objectiveDialog.mode === 'edit' ? objectiveDialog.objective : null}
          saving={objectiveMutation.isPending}
          onOpenChange={(open) => {
            if (!open) setObjectiveDialog(null)
          }}
          onSave={updateObjective}
        />
      ) : null}
      {keyResultDialog ? (
        <KeyResultFormDialog
          key={`${keyResultDialog.objective.id}-${keyResultDialog.item?.id ?? 'new'}`}
          open
          objectiveTitle={keyResultDialog.objective.title}
          item={keyResultDialog.item}
          saving={keyResultMutation.isPending}
          onOpenChange={(open) => {
            if (!open) setKeyResultDialog(null)
          }}
          onSave={updateKeyResult}
        />
      ) : null}
    </PageLayout>
  )
}
