import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate, useParams, useSearch } from '@tanstack/react-router'
import {
  CalendarDays,
  Check,
  CircleDollarSign,
  FileText,
  ListChecks,
  Megaphone,
  Pencil,
  Plus,
  ShieldAlert,
} from 'lucide-react'

import { authSessionQueryOptions, hasPermission } from '@/shared/auth/session'
import { presentError } from '@/shared/errors'
import { Alert } from '@/shared/ui/alert'
import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'
import { DatePickerField } from '@/shared/ui/date-picker-field'
import { Dialog } from '@/shared/ui/dialog'
import { DropdownSelect } from '@/shared/ui/dropdown-select'
import { EmptyState, ErrorState, SectionErrorState, Skeleton } from '@/shared/ui/feedback-states'
import { FormControl, TextArea, TextInput } from '@/shared/ui/form-control'
import { FormSection } from '@/shared/ui/form-section'
import { ResponsivePageActionLabel } from '@/shared/ui/page-header'
import { PageLayout } from '@/shared/ui/page-layout'
import { PageBackLinkContent, pageBackLinkClassName } from '@/shared/ui/page-back-link'
import { ProgressBar } from '@/shared/ui/progress-bar'
import { StatusChip, type StatusTone } from '@/shared/ui/status-chip'

import {
  marketingCampaignsApi,
  type CampaignWorkspaceDto,
} from '../features/campaigns/campaigns.api'
import {
  marketingCampaignQueryKeys,
  marketingCampaignQueries,
} from '../features/campaigns/campaigns.queries'
import type { CampaignWorkspaceSearch } from '../features/campaigns/campaigns.search'
import { MarketingMetricCard } from '../shared/marketing-metric-card'
import { CampaignPublicPagePanel } from './campaign-public-page-panel'

type WorkspaceAction =
  'task' | 'update' | 'expense' | 'asset' | 'risk' | 'decision' | 'analysis' | 'edit' | null
type FieldSpec = {
  key: string
  label: string
  kind?: 'text' | 'textarea' | 'date' | 'number' | 'select'
  options?: Array<{ value: string; label: string }>
  required?: boolean
}

const actionFields: Record<Exclude<WorkspaceAction, null>, FieldSpec[]> = {
  task: [
    { key: 'title', label: 'Task title', required: true },
    { key: 'description', label: 'Description', kind: 'textarea' },
    {
      key: 'priority',
      label: 'Priority',
      kind: 'select',
      options: ['low', 'medium', 'high', 'critical'].map((value) => ({
        value,
        label: value[0].toUpperCase() + value.slice(1),
      })),
    },
    { key: 'due_date', label: 'Due date', kind: 'date' },
  ],
  update: [
    {
      key: 'update_type',
      label: 'Update type',
      kind: 'select',
      options: ['progress', 'result', 'blocker', 'decision_request', 'insight', 'handover'].map(
        (value) => ({ value, label: value.replaceAll('_', ' ') }),
      ),
    },
    { key: 'text', label: 'Update', kind: 'textarea', required: true },
    { key: 'blocker', label: 'Blocker', kind: 'textarea' },
    { key: 'next_action', label: 'Next action' },
  ],
  expense: [
    { key: 'vendor', label: 'Vendor', required: true },
    { key: 'amount', label: 'Amount (NGN)', kind: 'number', required: true },
    {
      key: 'category',
      label: 'Category',
      kind: 'select',
      options: ['paid_media', 'production', 'event', 'printing', 'other'].map((value) => ({
        value,
        label: value.replaceAll('_', ' '),
      })),
    },
    {
      key: 'status',
      label: 'Status',
      kind: 'select',
      options: ['requested', 'approved', 'paid', 'rejected'].map((value) => ({
        value,
        label: value[0].toUpperCase() + value.slice(1),
      })),
    },
    { key: 'description', label: 'Description', kind: 'textarea' },
  ],
  asset: [
    { key: 'name', label: 'Asset name', required: true },
    {
      key: 'asset_type',
      label: 'Asset type',
      kind: 'select',
      options: [
        'video',
        'graphic',
        'carousel',
        'landing_page',
        'email',
        'whatsapp_template',
        'radio_script',
        'billboard_artwork',
        'brochure',
        'sales_kit',
        'event_material',
        'other',
      ].map((value) => ({ value, label: value.replaceAll('_', ' ') })),
    },
    { key: 'due_date', label: 'Due date', kind: 'date' },
    { key: 'description', label: 'Description', kind: 'textarea' },
    { key: 'specifications', label: 'Specifications', kind: 'textarea' },
  ],
  risk: [
    { key: 'title', label: 'Risk or blocker', kind: 'textarea', required: true },
    {
      key: 'record_type',
      label: 'Type',
      kind: 'select',
      options: ['risk', 'blocker', 'issue', 'change_request', 'dependency', 'assumption'].map(
        (value) => ({ value, label: value.replaceAll('_', ' ') }),
      ),
    },
    {
      key: 'severity',
      label: 'Severity',
      kind: 'select',
      options: ['low', 'medium', 'high', 'critical'].map((value) => ({
        value,
        label: value[0].toUpperCase() + value.slice(1),
      })),
    },
    { key: 'mitigation', label: 'Mitigation', kind: 'textarea' },
  ],
  decision: [
    { key: 'decision', label: 'Decision', kind: 'textarea', required: true },
    { key: 'owner', label: 'Decision owner' },
    { key: 'approver', label: 'Approver' },
    { key: 'reason', label: 'Reason', kind: 'textarea' },
  ],
  analysis: [
    { key: 'conclusion', label: 'Conclusion', kind: 'textarea', required: true },
    { key: 'worked', label: 'What worked', kind: 'textarea' },
    { key: 'failed', label: 'What did not work', kind: 'textarea' },
    { key: 'lessons', label: 'Lessons', kind: 'textarea' },
    { key: 'next_actions', label: 'Next actions', kind: 'textarea' },
  ],
  edit: [
    { key: 'name', label: 'Campaign name', required: true },
    {
      key: 'status',
      label: 'Status',
      kind: 'select',
      options: ['draft', 'active', 'paused', 'completed'].map((value) => ({
        value,
        label: value[0].toUpperCase() + value.slice(1),
      })),
    },
    {
      key: 'channel',
      label: 'Channel',
      kind: 'select',
      options: ['social_media', 'email', 'search', 'display', 'video', 'other'].map((value) => ({
        value,
        label: value.replaceAll('_', ' '),
      })),
    },
    { key: 'division', label: 'Division' },
    { key: 'budget_allocated', label: 'Allocated budget (NGN)', kind: 'number' },
    { key: 'budget_spent', label: 'Recorded spend (NGN)', kind: 'number' },
    { key: 'start_date', label: 'Start date', kind: 'date' },
    { key: 'end_date', label: 'End date', kind: 'date' },
  ],
}

function money(value: string | number | null | undefined): string {
  const parsed = Number(value)
  return Number.isFinite(parsed)
    ? new Intl.NumberFormat('en-NG', {
        style: 'currency',
        currency: 'NGN',
        maximumFractionDigits: 0,
      }).format(parsed)
    : '—'
}

function count(value: number | undefined): string {
  return new Intl.NumberFormat('en-NG').format(value ?? 0)
}

function label(value: string | undefined): string {
  return (value ?? '').replaceAll('_', ' ').replace(/\b\w/g, (character) => character.toUpperCase())
}

function tone(status: string): StatusTone {
  if (['active', 'approved', 'live', 'done', 'paid'].includes(status)) return 'success'
  if (['paused', 'review', 'in_progress', 'requested', 'monitoring'].includes(status))
    return 'warning'
  if (['rejected', 'blocked', 'critical', 'closed'].includes(status)) return 'danger'
  return 'neutral'
}

function recordText(record: Record<string, unknown>, key: string, fallback = '—'): string {
  const value = record[key]
  return typeof value === 'string' || typeof value === 'number' ? String(value) : fallback
}

function scopeKey(permissions: Record<string, string[]>, employeeId: string): string {
  return `${employeeId}:${Object.entries(permissions)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([resource, actions]) => `${resource}:${[...actions].sort().join(',')}`)
    .join('|')}`
}

function ActionDialog({
  action,
  initial,
  error,
  busy,
  onChange,
  onClose,
  onSave,
}: {
  action: Exclude<WorkspaceAction, null>
  initial: Record<string, string>
  error: string
  busy: boolean
  onChange: (values: Record<string, string>) => void
  onClose: () => void
  onSave: () => void
}) {
  const fields = actionFields[action]
  const titleByAction: Record<Exclude<WorkspaceAction, null>, string> = {
    task: 'Add campaign task',
    update: 'Record campaign update',
    expense: 'Record campaign expense',
    asset: 'Add campaign asset',
    risk: 'Record campaign risk',
    decision: 'Record campaign decision',
    analysis: 'Campaign post-analysis',
    edit: 'Edit campaign',
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) onClose()
      }}
      title={titleByAction[action]}
      description="Save changes to this campaign workspace."
      size="lg"
      fitContent
      compactOnMobile
      dismissDisabled={busy}
      footer={
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="outline" disabled={busy} onClick={onClose}>
            Cancel
          </Button>
          <Button isLoading={busy} onClick={onSave}>
            {action === 'edit' ? 'Save changes' : 'Save'}
          </Button>
        </div>
      }
    >
      {error ? (
        <Alert tone="danger" role="alert" title="Could not save">
          {error}
        </Alert>
      ) : null}
      <FormSection className="tablet:grid-cols-2 grid min-w-0 grid-cols-1 gap-4">
        {fields.map((field) => (
          <FormControl
            key={field.key}
            id={`campaign-action-${field.key}`}
            label={field.label}
            required={field.required}
            className={field.kind === 'textarea' ? 'tablet:col-span-2' : undefined}
          >
            {field.kind === 'textarea' ? (
              <TextArea
                value={initial[field.key] ?? ''}
                onChange={(event) =>
                  onChange({ ...initial, [field.key]: event.currentTarget.value })
                }
              />
            ) : field.kind === 'date' ? (
              <DatePickerField
                value={initial[field.key] ?? ''}
                onValueChange={(value) => onChange({ ...initial, [field.key]: value })}
                clearable
              />
            ) : field.kind === 'select' ? (
              <DropdownSelect
                value={initial[field.key] ?? field.options?.[0]?.value ?? ''}
                options={field.options ?? []}
                onChange={(value) => onChange({ ...initial, [field.key]: value })}
              />
            ) : (
              <TextInput
                type={field.kind === 'number' ? 'number' : 'text'}
                min={field.kind === 'number' ? 0 : undefined}
                step={field.kind === 'number' ? 1 : undefined}
                inputMode={field.kind === 'number' ? 'decimal' : undefined}
                value={initial[field.key] ?? ''}
                onChange={(event) =>
                  onChange({ ...initial, [field.key]: event.currentTarget.value })
                }
              />
            )}
          </FormControl>
        ))}
        {action === 'analysis' ? (
          <label className="text-body-sm text-text-primary tablet:col-span-2 flex items-start gap-2">
            <input
              type="checkbox"
              checked={initial.mark_campaign_completed === 'true'}
              onChange={(event) =>
                onChange({
                  ...initial,
                  mark_campaign_completed: event.currentTarget.checked ? 'true' : 'false',
                })
              }
            />
            Mark this campaign completed after saving the analysis
          </label>
        ) : null}
      </FormSection>
    </Dialog>
  )
}

function RecordSection({
  title,
  icon,
  items,
  empty,
  onAdd,
  canCreate,
  onToggleTask,
  canUpdate,
}: {
  title: string
  icon: React.ReactNode
  items: Array<Record<string, unknown>>
  empty: string
  onAdd?: () => void
  canCreate: boolean
  onToggleTask?: (id: number, status: string) => void
  canUpdate: boolean
}) {
  return (
    <Card className="tablet:p-5 min-w-0 space-y-4 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="bg-nav-area-marketing-soft text-nav-area-marketing rounded-control flex size-9 items-center justify-center">
            {icon}
          </span>
          <h2 className="text-h3 text-text-primary font-semibold">{title}</h2>
          <StatusChip dense label={count(items.length)} tone="neutral" />
        </div>
        {canCreate && onAdd ? (
          <Button
            variant="outline"
            size="sm"
            onClick={onAdd}
            leadingIcon={<Plus className="size-4" aria-hidden="true" />}
          >
            Add
          </Button>
        ) : null}
      </div>
      {items.length ? (
        <ul className="divide-border-subtle divide-y">
          {items.map((item, index) => {
            const id = Number(item.id)
            const status = recordText(item, 'status', '')
            const titleText = recordText(
              item,
              'title',
              recordText(item, 'name', recordText(item, 'decision', 'Workspace record')),
            )
            const date = recordText(item, 'due_date', recordText(item, 'created_at', ''))
            return (
              <li
                key={Number.isFinite(id) ? id : index}
                className="flex min-w-0 flex-wrap items-start justify-between gap-3 py-3 first:pt-0 last:pb-0"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-label text-text-primary font-semibold break-words">
                      {titleText}
                    </p>
                    {status ? <StatusChip dense label={label(status)} tone={tone(status)} /> : null}
                  </div>
                  {recordText(
                    item,
                    'description',
                    recordText(item, 'text', recordText(item, 'mitigation', '')),
                  ) ? (
                    <p className="text-body-sm text-text-secondary mt-1 whitespace-pre-line">
                      {recordText(
                        item,
                        'description',
                        recordText(item, 'text', recordText(item, 'mitigation', '')),
                      )}
                    </p>
                  ) : null}
                  <p className="text-caption text-text-muted mt-1">
                    {[
                      recordText(item, 'owner_name', ''),
                      date ? `Due ${date.slice(0, 10)}` : '',
                      recordText(item, 'vendor', ''),
                      item.amount !== undefined ? money(String(item.amount)) : '',
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                </div>
                {onToggleTask && canUpdate && Number.isFinite(id) && status !== 'done' ? (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => onToggleTask(id, 'done')}
                    leadingIcon={<Check className="size-4" aria-hidden="true" />}
                  >
                    Complete
                  </Button>
                ) : null}
              </li>
            )
          })}
        </ul>
      ) : (
        <p className="text-body-sm text-text-secondary rounded-control bg-surface-muted px-3 py-4">
          {empty}
        </p>
      )}
    </Card>
  )
}

export function MarketingCampaignWorkspacePage() {
  const navigate = useNavigate()
  const { campaignId: campaignIdParam } = useParams({
    from: '/_protected/marketing/campaigns/$campaignId',
  })
  const search = useSearch({
    from: '/_protected/marketing/campaigns/$campaignId',
  }) as CampaignWorkspaceSearch
  const campaignId = Number(campaignIdParam)
  const sessionQuery = useQuery(authSessionQueryOptions())
  const session = sessionQuery.data
  const permissions = session?.permissions ?? {}
  const canView = Boolean(session && hasPermission(permissions, 'marketing_campaigns', 'view'))
  const canCreate = Boolean(session && hasPermission(permissions, 'marketing_campaigns', 'create'))
  const canUpdate = Boolean(session && hasPermission(permissions, 'marketing_campaigns', 'update'))
  const canDelete = Boolean(session && hasPermission(permissions, 'marketing_campaigns', 'delete'))
  const userId = session?.user.id ?? 0
  const scope = scopeKey(permissions, session?.employee.employee_id ?? '')
  const queryClient = useQueryClient()
  const workspaceQuery = useQuery({
    ...marketingCampaignQueries.workspace(userId, scope, campaignId),
    enabled: canView && Number.isInteger(campaignId) && campaignId > 0,
  })
  const [action, setAction] = useState<WorkspaceAction>(null)
  const [actionValues, setActionValues] = useState<Record<string, string>>({})
  const [actionError, setActionError] = useState('')
  const [successMessage, setSuccessMessage] = useState('')

  const updateSearch = (tab: CampaignWorkspaceSearch['tab']) => {
    void navigate({
      to: '/marketing/campaigns/$campaignId',
      params: { campaignId: campaignIdParam },
      search: (previous: CampaignWorkspaceSearch) => ({ ...previous, tab }),
      resetScroll: false,
    })
  }
  const returnToCampaigns = () =>
    navigate({
      to: '/marketing/campaigns',
      search: () => ({
        q: search.returnQ,
        status: search.returnStatus,
        channel: search.returnChannel,
        periodStart: search.returnPeriodStart,
        periodEnd: search.returnPeriodEnd,
        tab: search.returnTab,
      }),
    })
  const invalidate = async () => {
    await Promise.all([
      queryClient.invalidateQueries({
        queryKey: marketingCampaignQueryKeys.workspace(userId, scope, campaignId),
      }),
      queryClient.invalidateQueries({ queryKey: marketingCampaignQueryKeys.panels(userId, scope) }),
    ])
  }
  const saveMutation = useMutation({
    mutationFn: async (variables: {
      action: Exclude<WorkspaceAction, null>
      values: Record<string, string>
    }) => {
      const values = { ...variables.values }
      if (variables.action === 'task') return marketingCampaignsApi.createTask(campaignId, values)
      if (variables.action === 'update')
        return marketingCampaignsApi.createUpdate(campaignId, values)
      if (variables.action === 'expense')
        return marketingCampaignsApi.createExpense(campaignId, {
          ...values,
          amount: Number(values.amount),
        })
      if (variables.action === 'asset') return marketingCampaignsApi.createAsset(campaignId, values)
      if (variables.action === 'risk') return marketingCampaignsApi.createRisk(campaignId, values)
      if (variables.action === 'decision')
        return marketingCampaignsApi.createDecision(campaignId, values)
      if (variables.action === 'analysis')
        return marketingCampaignsApi.savePostAnalysis(campaignId, {
          ...values,
          mark_campaign_completed: values.mark_campaign_completed === 'true',
        })
      const payload: Record<string, unknown> = {
        ...values,
        budget_allocated: Number(values.budget_allocated),
        budget_spent: Number(values.budget_spent),
        start_date: values.start_date || null,
        end_date: values.end_date || null,
      }
      return marketingCampaignsApi.update(campaignId, payload)
    },
    onSuccess: async () => {
      setAction(null)
      setActionValues({})
      setActionError('')
      setSuccessMessage('Campaign workspace updated.')
      await invalidate()
    },
    onError: (error) => setActionError(presentError(error, 'form-submit').message),
  })
  const taskMutation = useMutation({
    mutationFn: ({ taskId, status }: { taskId: number; status: string }) =>
      marketingCampaignsApi.updateTask(taskId, { status }),
    onSuccess: () => void invalidate(),
  })

  function openAction(next: Exclude<WorkspaceAction, null>) {
    const workspace = workspaceQuery.data as CampaignWorkspaceDto | undefined
    const campaign = workspace?.campaign
    setAction(next)
    setActionError('')
    if (next === 'edit' && campaign) {
      setActionValues({
        name: campaign.name,
        status: campaign.status,
        channel: campaign.channel,
        division: campaign.division ?? '',
        budget_allocated: String(campaign.budget_allocated),
        budget_spent: String(campaign.budget_spent),
        start_date: campaign.start_date ?? '',
        end_date: campaign.end_date ?? '',
      })
      return
    }
    const defaults: Record<string, string> = {
      task: 'priority=medium',
      update: 'update_type=progress',
      expense: 'category=other&status=requested',
      asset: 'asset_type=other',
      risk: 'record_type=risk&severity=medium',
      decision: '',
      analysis: 'mark_campaign_completed=false',
    }
    setActionValues(Object.fromEntries(new URLSearchParams(defaults[next])))
  }

  function saveAction() {
    if (!action) return
    const required = actionFields[action]
      .filter((field) => field.required)
      .find((field) => !(actionValues[field.key] ?? '').trim())
    if (required) return setActionError(`${required.label} is required.`)
    if (
      action === 'expense' &&
      (!Number.isFinite(Number(actionValues.amount)) || Number(actionValues.amount) <= 0)
    ) {
      return setActionError('Enter an amount greater than zero.')
    }
    if (
      action === 'edit' &&
      actionValues.start_date &&
      actionValues.end_date &&
      actionValues.start_date > actionValues.end_date
    ) {
      return setActionError('The end date must be on or after the start date.')
    }
    const values = { ...actionValues }
    if (action === 'analysis') values.analysis_date = new Date().toISOString().slice(0, 10)
    if (action === 'update') values.update_date = new Date().toISOString().slice(0, 10)
    if (action === 'decision') values.decision_date = new Date().toISOString().slice(0, 10)
    if (action === 'expense') values.expense_date = new Date().toISOString().slice(0, 10)
    if (action === 'asset' && !values.due_date) delete values.due_date
    if (action === 'task' && !values.due_date) delete values.due_date
    saveMutation.mutate({ action, values })
  }

  const campaignListLink = (
    <Link
      to="/marketing/campaigns"
      search={() => ({
        q: search.returnQ,
        status: search.returnStatus,
        channel: search.returnChannel,
        periodStart: search.returnPeriodStart,
        periodEnd: search.returnPeriodEnd,
        tab: search.returnTab,
      })}
      className={pageBackLinkClassName}
    >
      <PageBackLinkContent>Campaigns</PageBackLinkContent>
    </Link>
  )

  if (!Number.isInteger(campaignId) || campaignId <= 0) {
    return (
      <PageLayout title="Campaign workspace" backLink={campaignListLink} actionsInline>
        <ErrorState
          title="Campaign not found"
          description="The campaign link is incomplete or invalid. Return to Campaigns and open a workspace from the list."
        />
      </PageLayout>
    )
  }

  const workspace = workspaceQuery.data as CampaignWorkspaceDto | undefined
  const campaign = workspace?.campaign
  const activityFeed = workspace?.activity_feed ?? []
  const tabItems = [
    { id: 'overview', label: 'Overview' },
    { id: 'activity', label: 'Activity & delivery' },
    { id: 'public-page', label: 'Public page & leads' },
  ] as const

  return (
    <PageLayout
      title={campaign?.name ?? 'Campaign workspace'}
      leading={<Megaphone className="text-nav-area-marketing size-5" aria-hidden="true" />}
      backLink={campaignListLink}
      actionsInline
      actions={
        canUpdate ? (
          <Button
            variant="outline"
            size="sm"
            aria-label="Edit campaign"
            className="max-[480px]:text-caption max-[480px]:min-h-9 max-[480px]:px-3 max-[361px]:size-9 max-[361px]:px-0"
            onClick={() => openAction('edit')}
            leadingIcon={<Pencil className="size-4" aria-hidden="true" />}
          >
            <ResponsivePageActionLabel full="Edit campaign" compact="Edit" />
          </Button>
        ) : undefined
      }
      toolbar={
        campaign ? (
          <div
            className="flex min-w-0 flex-wrap items-center gap-2"
            role="tablist"
            aria-label="Campaign workspace sections"
          >
            {tabItems.map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={search.tab === tab.id}
                onClick={() => updateSearch(tab.id)}
                className={`rounded-control text-label px-3 py-2 font-semibold transition-colors ${search.tab === tab.id ? 'bg-nav-area-marketing-soft text-nav-area-marketing' : 'text-text-secondary hover:bg-surface-muted'}`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        ) : undefined
      }
    >
      {!canView ? (
        <ErrorState
          title="You do not have campaign access"
          description="Your role does not include permission to view campaign workspaces."
        />
      ) : null}
      {workspaceQuery.isError && !workspace ? (
        <ErrorState
          title="Campaign workspace could not load"
          error={workspaceQuery.error}
          action={
            <div className="flex gap-2">
              <Button variant="outline" onClick={() => void returnToCampaigns()}>
                Back to Campaigns
              </Button>
              <Button onClick={() => void workspaceQuery.refetch()}>Try again</Button>
            </div>
          }
        />
      ) : null}
      {workspaceQuery.isLoading && !workspace ? (
        <div className="space-y-4">
          <Skeleton className="h-44" />
          <Skeleton className="h-72" />
        </div>
      ) : null}
      {workspace && campaign ? (
        <div className="space-y-5">
          {successMessage ? (
            <Alert tone="success" title="Saved">
              {successMessage}
            </Alert>
          ) : null}
          {workspaceQuery.isError ? (
            <SectionErrorState
              description="Showing the last loaded workspace data."
              error={workspaceQuery.error}
            />
          ) : null}
          {workspaceQuery.isFetching ? (
            <p className="text-caption text-text-secondary" role="status">
              Updating workspace…
            </p>
          ) : null}
          <Card className="from-nav-area-marketing-soft/70 to-surface tablet:p-5 wide:grid-cols-[minmax(0,1fr)_minmax(16rem,0.7fr)] grid min-w-0 grid-cols-1 gap-4 bg-gradient-to-br p-4">
            <div className="min-w-0 space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <StatusChip label={label(campaign.status)} tone={tone(campaign.status)} />
                <span className="text-caption text-text-secondary">
                  {label(campaign.channel)}
                  {campaign.branch_name ? ` · ${campaign.branch_name}` : ''}
                </span>
              </div>
              <p className="text-body-sm text-text-secondary whitespace-pre-line">
                {campaign.description || 'No campaign description has been added.'}
              </p>
              <p className="text-caption text-text-secondary">
                {campaign.start_date || 'Start date not set'}
                {campaign.end_date ? ` – ${campaign.end_date}` : ''} · Owner:{' '}
                {campaign.created_by_name || 'Not assigned'}
              </p>
            </div>
            <div className="rounded-control bg-surface/85 min-w-0 p-4">
              <div className="flex items-center justify-between gap-3">
                <span className="text-label text-text-primary font-semibold">
                  Budget utilization
                </span>
                <span className="text-label text-text-primary font-semibold tabular-nums">
                  {workspace.budget.utilization_pct}%
                </span>
              </div>
              <ProgressBar
                value={workspace.budget.utilization_pct}
                label="Campaign budget utilization"
                valueText={`${workspace.budget.utilization_pct}% committed`}
                className="mt-3"
              />
              <div className="text-body-sm mt-3 grid grid-cols-2 gap-3">
                <div>
                  <p className="text-caption text-text-secondary">Allocated</p>
                  <p className="text-text-primary font-semibold">
                    {money(workspace.budget.budget_allocated)}
                  </p>
                </div>
                <div>
                  <p className="text-caption text-text-secondary">Committed</p>
                  <p className="text-text-primary font-semibold">
                    {money(workspace.budget.workspace_committed)}
                  </p>
                </div>
              </div>
            </div>
          </Card>

          {search.tab === 'overview' ? (
            <>
              <div className="tablet:grid-cols-2 wide:grid-cols-4 grid min-w-0 grid-cols-1 gap-3">
                <MarketingMetricCard
                  label="Leads in current period"
                  value={count(workspace.performance.lead_count)}
                  detail="Linked by campaign record"
                  icon={<Megaphone className="size-5" aria-hidden="true" />}
                />
                <MarketingMetricCard
                  label="Qualified leads"
                  value={count(workspace.performance.qualified_count)}
                  detail={`${workspace.performance.qualified_rate}% of linked leads`}
                  icon={<ListChecks className="size-5" aria-hidden="true" />}
                />
                <MarketingMetricCard
                  label="Estimated won value"
                  value={money(workspace.performance.estimated_won_revenue)}
                  detail="Based on won leads, not payments"
                  icon={<CircleDollarSign className="size-5" aria-hidden="true" />}
                />
                <MarketingMetricCard
                  label="Open tasks"
                  value={count(workspace.tasks.summary.open)}
                  detail={`${count(workspace.tasks.summary.done)} completed`}
                  icon={<Check className="size-5" aria-hidden="true" />}
                />
              </div>
              <div className="wide:grid-cols-2 grid min-w-0 grid-cols-1 gap-4">
                <RecordSection
                  title="Tasks"
                  icon={<ListChecks className="size-5" aria-hidden="true" />}
                  items={workspace.tasks.items}
                  empty="No campaign tasks yet."
                  onAdd={() => openAction('task')}
                  canCreate={canCreate}
                  canUpdate={canUpdate}
                  onToggleTask={(taskId, status) => taskMutation.mutate({ taskId, status })}
                />
                <Card className="tablet:p-5 min-w-0 space-y-4 p-4">
                  <div className="flex items-center gap-2">
                    <span className="bg-nav-area-marketing-soft text-nav-area-marketing rounded-control flex size-9 items-center justify-center">
                      <FileText className="size-5" aria-hidden="true" />
                    </span>
                    <h2 className="text-h3 text-text-primary font-semibold">Latest activity</h2>
                  </div>
                  {activityFeed.length ? (
                    <ul className="divide-border-subtle divide-y">
                      {activityFeed.slice(0, 4).map((item, index) => (
                        <li key={recordText(item, 'id', String(index))} className="py-3 first:pt-0">
                          <p className="text-label text-text-primary font-semibold">
                            {label(recordText(item, 'type', 'update'))}
                          </p>
                          <p className="text-body-sm text-text-secondary mt-1 break-words">
                            {recordText(
                              item,
                              'title',
                              recordText(
                                item,
                                'text',
                                recordText(item, 'name', 'Campaign activity recorded.'),
                              ),
                            )}
                          </p>
                          <p className="text-caption text-text-muted mt-1">
                            {recordText(item, 'created_at', '').slice(0, 16).replace('T', ' ')}
                          </p>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-body-sm text-text-secondary rounded-control bg-surface-muted p-3">
                      No campaign activity has been recorded.
                    </p>
                  )}
                  {canCreate ? (
                    <Button variant="outline" size="sm" onClick={() => openAction('update')}>
                      Record update
                    </Button>
                  ) : null}
                </Card>
              </div>
              <Alert tone="info" title="Campaign results">
                The period funnel and estimated revenue use linked lead records. Spend combines
                campaign spend and workspace expense records; external media platforms and collected
                payments are not connected here.
              </Alert>
            </>
          ) : null}

          {search.tab === 'activity' ? (
            <>
              <div className="flex min-w-0 flex-wrap justify-end gap-2">
                {canCreate ? (
                  <>
                    <Button variant="outline" size="sm" onClick={() => openAction('task')}>
                      Add task
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => openAction('asset')}>
                      Add asset
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => openAction('expense')}>
                      Record expense
                    </Button>
                    <Button size="sm" onClick={() => openAction('update')}>
                      Record update
                    </Button>
                  </>
                ) : null}
              </div>
              {taskMutation.isError ? (
                <SectionErrorState
                  description="The task could not be completed."
                  error={taskMutation.error}
                  onRetry={() => taskMutation.reset()}
                />
              ) : null}
              {saveMutation.isError ? (
                <Alert tone="danger" role="alert" title="Workspace action failed">
                  {actionError || 'Try again. Your form details are still available.'}
                </Alert>
              ) : null}
              <div className="wide:grid-cols-2 grid min-w-0 grid-cols-1 gap-4">
                <RecordSection
                  title="Tasks"
                  icon={<ListChecks className="size-5" aria-hidden="true" />}
                  items={workspace.tasks.items}
                  empty="No campaign tasks yet."
                  onAdd={() => openAction('task')}
                  canCreate={canCreate}
                  canUpdate={canUpdate}
                  onToggleTask={(taskId, status) => taskMutation.mutate({ taskId, status })}
                />
                <RecordSection
                  title="Creative assets"
                  icon={<FileText className="size-5" aria-hidden="true" />}
                  items={workspace.assets.items}
                  empty="No assets have been added."
                  onAdd={() => openAction('asset')}
                  canCreate={canCreate}
                  canUpdate={canUpdate}
                />
                <RecordSection
                  title="Budget expenses"
                  icon={<CircleDollarSign className="size-5" aria-hidden="true" />}
                  items={workspace.budget.expenses}
                  empty="No workspace expenses have been recorded."
                  onAdd={() => openAction('expense')}
                  canCreate={canCreate}
                  canUpdate={canUpdate}
                />
                <RecordSection
                  title="Risks and blockers"
                  icon={<ShieldAlert className="size-5" aria-hidden="true" />}
                  items={workspace.risks.items}
                  empty="No open risks have been recorded."
                  onAdd={() => openAction('risk')}
                  canCreate={canCreate}
                  canUpdate={canUpdate}
                />
                <RecordSection
                  title="Decisions"
                  icon={<Check className="size-5" aria-hidden="true" />}
                  items={workspace.decisions}
                  empty="No decisions have been recorded."
                  onAdd={() => openAction('decision')}
                  canCreate={canCreate}
                  canUpdate={canUpdate}
                />
                <RecordSection
                  title="Progress updates"
                  icon={<CalendarDays className="size-5" aria-hidden="true" />}
                  items={workspace.updates}
                  empty="No progress updates have been recorded."
                  onAdd={() => openAction('update')}
                  canCreate={canCreate}
                  canUpdate={canUpdate}
                />
              </div>
              <Card className="tablet:p-5 space-y-3 p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-h3 text-text-primary font-semibold">
                      Post-campaign review
                    </h2>
                    <p className="text-body-sm text-text-secondary mt-1">
                      Capture outcomes and lessons after the campaign.
                    </p>
                  </div>
                  {canUpdate ? (
                    <Button variant="outline" size="sm" onClick={() => openAction('analysis')}>
                      {workspace.post_analysis ? 'Edit review' : 'Add review'}
                    </Button>
                  ) : null}
                </div>
                {workspace.post_analysis ? (
                  <p className="text-body-sm text-text-primary whitespace-pre-line">
                    {recordText(workspace.post_analysis, 'conclusion')}
                  </p>
                ) : (
                  <p className="text-body-sm text-text-secondary">
                    No post-campaign review has been recorded.
                  </p>
                )}
              </Card>
              <Card className="tablet:p-5 space-y-3 p-4">
                <div>
                  <h2 className="text-h3 text-text-primary font-semibold">Recent activity</h2>
                  <p className="text-caption text-text-secondary mt-1">
                    Latest changes recorded for this campaign.
                  </p>
                </div>
                {activityFeed.length ? (
                  <ul className="divide-border-subtle divide-y">
                    {activityFeed.map((item, index) => (
                      <li key={recordText(item, 'id', String(index))} className="py-3">
                        <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
                          <p className="text-label text-text-primary font-semibold">
                            {label(recordText(item, 'type', 'update'))}
                          </p>
                          <time className="text-caption text-text-secondary">
                            {recordText(item, 'created_at', '').slice(0, 16).replace('T', ' ')}
                          </time>
                        </div>
                        <p className="text-body-sm text-text-secondary mt-1 break-words">
                          {recordText(item, 'title', recordText(item, 'text', 'Campaign activity'))}
                        </p>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <EmptyState
                    title="No activity recorded"
                    description="Updates, tasks, expenses, and decisions will be listed here."
                  />
                )}
              </Card>
            </>
          ) : null}

          {search.tab === 'public-page' ? (
            <CampaignPublicPagePanel
              campaignId={campaignId}
              campaignName={campaign.name}
              canCreate={canCreate}
              canUpdate={canUpdate}
              canDelete={canDelete}
              userId={userId}
              scopeKey={scope}
            />
          ) : null}
        </div>
      ) : null}
      {action ? (
        <ActionDialog
          action={action}
          initial={actionValues}
          error={actionError}
          busy={saveMutation.isPending}
          onChange={setActionValues}
          onClose={() => {
            setAction(null)
            setActionError('')
          }}
          onSave={saveAction}
        />
      ) : null}
    </PageLayout>
  )
}
