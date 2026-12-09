import { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { ArrowRight, CalendarDays, Megaphone, Plus, Search, Wallet } from 'lucide-react'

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
import { StatusChip, type StatusTone } from '@/shared/ui/status-chip'

import {
  marketingCampaignsApi,
  type CampaignDto,
  type CampaignPanelDto,
  type CampaignRequestDto,
} from '../features/campaigns/campaigns.api'
import {
  marketingCampaignQueryKeys,
  marketingCampaignQueries,
} from '../features/campaigns/campaigns.queries'
import type { CampaignsSearch } from '../features/campaigns/campaigns.search'
import { MarketingMetricCard } from '../shared/marketing-metric-card'

type CampaignDialog = 'campaign' | 'request' | null

const statusOptions = [
  { value: 'all', label: 'All statuses' },
  { value: 'active', label: 'Active' },
  { value: 'paused', label: 'Paused' },
  { value: 'completed', label: 'Completed' },
  { value: 'draft', label: 'Draft' },
]

const channelOptions = [
  { value: 'all', label: 'All channels' },
  { value: 'social_media', label: 'Social media' },
  { value: 'email', label: 'Email' },
  { value: 'search', label: 'Search' },
  { value: 'display', label: 'Display' },
  { value: 'video', label: 'Video' },
  { value: 'other', label: 'Other' },
]

const tabOptions = [
  { value: 'portfolio', label: 'Campaign portfolio' },
  { value: 'requests', label: 'Requests & intake' },
]

const campaignSetupSteps = [
  {
    id: 'details',
    label: 'Campaign details',
    compactLabel: 'Details',
    detail: 'Name the campaign and choose where it will run.',
  },
  {
    id: 'budget',
    label: 'Budget & dates',
    compactLabel: 'Budget',
    detail: 'Set the budget, division, and campaign period.',
  },
] as const

const emptyCampaignForm = {
  name: '',
  description: '',
  channel: 'social_media',
  division: '',
  status: 'draft',
  budget_allocated: '',
  start_date: '',
  end_date: '',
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

function readable(value: string | undefined): string {
  return (value ?? '').replaceAll('_', ' ').replace(/\b\w/g, (character) => character.toUpperCase())
}

function statusTone(status: string): StatusTone {
  if (status === 'active' || status === 'approved' || status === 'converted') return 'success'
  if (status === 'paused' || status === 'under_review' || status === 'in_progress') return 'warning'
  if (status === 'rejected' || status === 'failed') return 'danger'
  return 'neutral'
}

function permissionScope(permissions: Record<string, string[]>, employeeId: string): string {
  return `${employeeId}:${Object.entries(permissions)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([resource, actions]) => `${resource}:${[...actions].sort().join(',')}`)
    .join('|')}`
}

function CampaignCard({
  campaign,
  canUpdate,
  canDelete,
  onOpen,
  onStatusChange,
  onDelete,
}: {
  campaign: CampaignDto
  canUpdate: boolean
  canDelete: boolean
  onOpen: () => void
  onStatusChange: (status: string) => void
  onDelete: () => void
}) {
  const metrics = campaign.metrics
  const pauseLabel = campaign.status === 'active' ? 'Pause' : 'Resume'
  return (
    <Card className="tablet:p-5 min-w-0 space-y-4 p-4" elevation="sm">
      <div className="flex min-w-0 items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-caption text-nav-area-marketing font-semibold">
            {readable(campaign.division) || 'Marketing'}
            {campaign.branch_name ? ` · ${campaign.branch_name}` : ''}
          </p>
          <h3 className="text-h3 text-text-primary mt-1 font-semibold break-words">
            {campaign.name}
          </h3>
          <p className="text-body-sm text-text-secondary mt-1">
            {readable(campaign.channel)}
            {campaign.start_date ? ` · ${campaign.start_date}` : ''}
            {campaign.end_date ? ` – ${campaign.end_date}` : ''}
          </p>
        </div>
        <StatusChip label={readable(campaign.status)} tone={statusTone(campaign.status)} />
      </div>
      {campaign.description ? (
        <p className="text-body-sm text-text-secondary line-clamp-2">{campaign.description}</p>
      ) : null}
      <div className="tablet:grid-cols-4 grid min-w-0 grid-cols-2 gap-2">
        <div className="rounded-control bg-surface-muted min-w-0 p-3">
          <p className="text-caption text-text-secondary">Budget spent</p>
          <p className="text-label text-text-primary mt-1 font-semibold">
            {money(campaign.budget_spent)}
          </p>
        </div>
        <div className="rounded-control bg-surface-muted min-w-0 p-3">
          <p className="text-caption text-text-secondary">Budget remaining</p>
          <p className="text-label text-text-primary mt-1 font-semibold">
            {money(campaign.budget_remaining)}
          </p>
        </div>
        <div className="rounded-control bg-surface-muted min-w-0 p-3">
          <p className="text-caption text-text-secondary">Leads in period</p>
          <p className="text-label text-text-primary mt-1 font-semibold">
            {count(metrics?.lead_count)}
          </p>
        </div>
        <div className="rounded-control bg-surface-muted min-w-0 p-3">
          <p className="text-caption text-text-secondary">Estimated won value</p>
          <p className="text-label text-text-primary mt-1 font-semibold">
            {money(metrics?.estimated_won_revenue)}
          </p>
        </div>
      </div>
      {campaign.is_over_budget ? (
        <Alert tone="warning" title="Campaign is over budget">
          Review the recorded spend before adding further commitments.
        </Alert>
      ) : null}
      <div className="border-border-subtle flex flex-wrap items-center justify-between gap-2 border-t pt-3">
        <Button
          variant="ghost"
          size="sm"
          leadingIcon={<ArrowRight className="size-4" aria-hidden="true" />}
          onClick={onOpen}
        >
          Open workspace
        </Button>
        <div className="flex flex-wrap gap-2">
          {canUpdate && ['active', 'paused'].includes(campaign.status) ? (
            <Button
              variant="outline"
              size="sm"
              onClick={() => onStatusChange(campaign.status === 'active' ? 'paused' : 'active')}
            >
              {pauseLabel}
            </Button>
          ) : null}
          {canDelete ? (
            <Button variant="danger" size="sm" onClick={onDelete}>
              Delete
            </Button>
          ) : null}
        </div>
      </div>
    </Card>
  )
}

function CampaignRequestCard({
  item,
  canReview,
  canConvert,
  busy,
  onReview,
  onConvert,
}: {
  item: CampaignRequestDto
  canReview: boolean
  canConvert: boolean
  busy: boolean
  onReview: () => void
  onConvert: () => void
}) {
  return (
    <Card className="tablet:p-5 min-w-0 space-y-3 p-4" elevation="sm">
      <div className="flex min-w-0 items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-caption text-text-secondary">
            {item.division ? readable(item.division) : 'Company request'}
          </p>
          <h3 className="text-h3 text-text-primary mt-1 font-semibold break-words">{item.title}</h3>
        </div>
        <StatusChip label={readable(item.status)} tone={statusTone(item.status)} />
      </div>
      <p className="text-body-sm text-text-secondary">{item.problem}</p>
      <div className="text-caption text-text-secondary flex min-w-0 flex-wrap gap-x-5 gap-y-2">
        <span>Requested by {item.requester_name || 'Team member'}</span>
        <span>Proposed budget {money(item.proposed_budget)}</span>
        {item.needed_by ? <span>Needed by {item.needed_by}</span> : null}
        {item.branch_name ? <span>{item.branch_name}</span> : null}
      </div>
      {item.review_note ? (
        <div className="rounded-control bg-surface-muted p-3">
          <p className="text-caption text-text-secondary">Review note</p>
          <p className="text-body-sm text-text-primary mt-1">{item.review_note}</p>
        </div>
      ) : null}
      <div className="border-border-subtle flex flex-wrap justify-end gap-2 border-t pt-3">
        {canReview && ['new', 'under_review'].includes(item.status) ? (
          <Button variant="outline" size="sm" disabled={busy} onClick={onReview}>
            {item.status === 'new' ? 'Start review' : 'Approve request'}
          </Button>
        ) : null}
        {canConvert &&
        ['approved', 'under_review'].includes(item.status) &&
        !item.converted_campaign_id ? (
          <Button size="sm" disabled={busy} onClick={onConvert}>
            Create campaign
          </Button>
        ) : null}
      </div>
    </Card>
  )
}

export function MarketingCampaignsPage() {
  const navigate = useNavigate()
  const search = useSearch({ from: '/_protected/marketing/campaigns' }) as CampaignsSearch
  const sessionQuery = useQuery(authSessionQueryOptions())
  const queryClient = useQueryClient()
  const session = sessionQuery.data
  const permissions = session?.permissions ?? {}
  const canList = Boolean(session && hasPermission(permissions, 'marketing_campaigns', 'list'))
  const canCreate = Boolean(session && hasPermission(permissions, 'marketing_campaigns', 'create'))
  const canUpdate = Boolean(session && hasPermission(permissions, 'marketing_campaigns', 'update'))
  const canDelete = Boolean(session && hasPermission(permissions, 'marketing_campaigns', 'delete'))
  const userId = session?.user.id ?? 0
  const scope = permissionScope(permissions, session?.employee.employee_id ?? '')
  const [dialog, setDialog] = useState<CampaignDialog>(null)
  const [deleteTarget, setDeleteTarget] = useState<CampaignDto | null>(null)
  const [actionFeedback, setActionFeedback] = useState<{
    tone: 'success' | 'danger'
    message: string
  } | null>(null)
  const [searchState, setSearchState] = useState({ routeValue: search.q, value: search.q })
  const searchValue = searchState.routeValue === search.q ? searchState.value : search.q
  const [formError, setFormError] = useState('')
  const [campaignForm, setCampaignForm] = useState({ ...emptyCampaignForm })
  const [campaignStep, setCampaignStep] = useState(0)
  const [campaignMaxStep, setCampaignMaxStep] = useState(0)
  const [campaignErrors, setCampaignErrors] = useState<
    Partial<Record<'name' | 'budget_allocated' | 'end_date', string>>
  >({})
  const [requestForm, setRequestForm] = useState({
    title: '',
    division: '',
    priority: 'medium',
    proposed_budget: '',
    needed_by: '',
    problem: '',
    audience: '',
    expected_outcome: '',
  })

  const params = {
    search: search.q,
    status: search.status === 'all' ? undefined : search.status,
    channel: search.channel === 'all' ? undefined : search.channel,
    period_start: search.periodStart || undefined,
    period_end: search.periodEnd || undefined,
    limit: 100,
  }
  const panelQuery = useQuery({
    ...marketingCampaignQueries.panel(userId, scope, params),
    enabled: canList && search.tab === 'portfolio',
  })
  const requestsQuery = useQuery({
    ...marketingCampaignQueries.requests(userId, scope, { search: search.q || undefined }),
    enabled: canList && search.tab === 'requests',
  })

  useEffect(() => {
    const q = searchValue.trim().slice(0, 120)
    if (q === search.q) return
    const timer = window.setTimeout(() => {
      void navigate({
        to: '/marketing/campaigns',
        search: (previous: CampaignsSearch) => ({ ...previous, q }),
        replace: true,
        resetScroll: false,
      })
    }, 250)
    return () => window.clearTimeout(timer)
  }, [navigate, search.q, searchValue])

  const invalidateCampaigns = async () => {
    await queryClient.invalidateQueries({
      queryKey: marketingCampaignQueryKeys.scoped(userId, scope),
    })
  }
  const createMutation = useMutation({
    mutationFn: (payload: Record<string, unknown>) => marketingCampaignsApi.create(payload),
    onSuccess: async () => {
      setDialog(null)
      setFormError('')
      setCampaignForm({ ...emptyCampaignForm })
      setCampaignStep(0)
      setCampaignMaxStep(0)
      setCampaignErrors({})
      await invalidateCampaigns()
    },
    onError: (error) => setFormError(presentError(error, 'form-submit').message),
  })
  const requestMutation = useMutation({
    mutationFn: (payload: Record<string, unknown>) => marketingCampaignsApi.createRequest(payload),
    onSuccess: async () => {
      setDialog(null)
      setFormError('')
      setRequestForm({
        title: '',
        division: '',
        priority: 'medium',
        proposed_budget: '',
        needed_by: '',
        problem: '',
        audience: '',
        expected_outcome: '',
      })
      await invalidateCampaigns()
    },
    onError: (error) => setFormError(presentError(error, 'form-submit').message),
  })
  const actionMutation = useMutation({
    mutationFn: async (action: {
      type: 'status' | 'delete' | 'review' | 'convert'
      id: number
      value?: string
    }) => {
      if (action.type === 'status')
        return marketingCampaignsApi.update(action.id, { status: action.value })
      if (action.type === 'delete') return marketingCampaignsApi.delete(action.id)
      if (action.type === 'review')
        return marketingCampaignsApi.updateRequest(action.id, {
          status: action.value,
          review_note: action.value === 'approved' ? 'Approved for campaign planning.' : undefined,
        })
      return marketingCampaignsApi.convertRequest(action.id, {
        channel: 'social_media',
        status: 'draft',
      })
    },
    onSuccess: async (result, action) => {
      if (action.type === 'delete') {
        setDeleteTarget(null)
        setActionFeedback({
          tone: 'success',
          message: 'Campaign and its linked workspace records were deleted.',
        })
      } else if (action.type === 'status') {
        setActionFeedback({ tone: 'success', message: 'Campaign status updated.' })
      } else if (action.type === 'review') {
        setActionFeedback({ tone: 'success', message: 'Campaign request updated.' })
      }
      await invalidateCampaigns()
      if (action.type === 'convert' && result && 'campaign' in result) {
        const campaign = (result as { campaign: CampaignDto }).campaign
        await navigate({
          to: '/marketing/campaigns/$campaignId',
          params: { campaignId: String(campaign.id) },
          search: { tab: 'overview' },
        })
      }
    },
    onError: (error) => {
      setActionFeedback({
        tone: 'danger',
        message: presentError(error, 'form-submit').message,
      })
    },
  })

  function updateSearch(patch: Partial<CampaignsSearch>) {
    void navigate({
      to: '/marketing/campaigns',
      search: (previous: CampaignsSearch) => ({ ...previous, ...patch }),
      resetScroll: false,
    })
  }

  function validateCampaignDetails() {
    const errors = campaignForm.name.trim() ? {} : { name: 'Enter a campaign name.' }
    setCampaignErrors((current) => ({ ...current, ...errors }))
    if (errors.name) document.getElementById('new-campaign-name')?.focus()
    return Object.keys(errors).length === 0
  }

  function validateCampaignBudget() {
    const errors: Partial<Record<'budget_allocated' | 'end_date', string>> = {}
    const budget = Number(campaignForm.budget_allocated)
    if (!campaignForm.budget_allocated.trim()) {
      errors.budget_allocated = 'Enter an allocated budget.'
    } else if (!Number.isFinite(budget) || budget < 0) {
      errors.budget_allocated = 'Enter a valid non-negative budget.'
    }
    if (
      campaignForm.start_date &&
      campaignForm.end_date &&
      campaignForm.start_date > campaignForm.end_date
    ) {
      errors.end_date = 'End date must be on or after the start date.'
    }
    setCampaignErrors((current) => ({ ...current, ...errors }))
    const invalidId = errors.budget_allocated ? 'new-campaign-budget' : 'new-campaign-end'
    if (Object.keys(errors).length) document.getElementById(invalidId)?.focus()
    return errors
  }

  function updateCampaignField(field: keyof typeof emptyCampaignForm, value: string) {
    setCampaignForm((current) => ({ ...current, [field]: value }))
    if (field === 'name' || field === 'budget_allocated' || field === 'end_date') {
      setCampaignErrors((current) => ({ ...current, [field]: undefined }))
    }
    setFormError('')
  }

  function openCampaignDialog() {
    createMutation.reset()
    setCampaignForm({ ...emptyCampaignForm })
    setCampaignStep(0)
    setCampaignMaxStep(0)
    setCampaignErrors({})
    setFormError('')
    setDialog('campaign')
  }

  function cancelDialog() {
    setDialog(null)
    setFormError('')
    if (dialog === 'campaign') {
      setCampaignForm({ ...emptyCampaignForm })
      setCampaignStep(0)
      setCampaignMaxStep(0)
      setCampaignErrors({})
    }
  }

  function createCampaign() {
    setFormError('')
    const nameValid = validateCampaignDetails()
    const budgetErrors = validateCampaignBudget()
    if (!nameValid) {
      setCampaignStep(0)
      return
    }
    if (Object.keys(budgetErrors).length > 0) return
    const budget = Number(campaignForm.budget_allocated)
    createMutation.mutate({
      name: campaignForm.name.trim(),
      description: campaignForm.description.trim(),
      channel: campaignForm.channel,
      division: campaignForm.division,
      status: campaignForm.status,
      budget_allocated: budget,
      start_date: campaignForm.start_date || null,
      end_date: campaignForm.end_date || null,
    })
  }

  function createRequest() {
    setFormError('')
    if (!requestForm.title.trim() || !requestForm.problem.trim()) {
      return setFormError('Add a request title and business rationale.')
    }
    const budget = Number(requestForm.proposed_budget || 0)
    if (!Number.isFinite(budget) || budget < 0)
      return setFormError('Enter a valid non-negative budget.')
    requestMutation.mutate({
      title: requestForm.title.trim(),
      division: requestForm.division,
      priority: requestForm.priority,
      proposed_budget: budget,
      needed_by: requestForm.needed_by || null,
      problem: requestForm.problem.trim(),
      audience: requestForm.audience.trim(),
      expected_outcome: requestForm.expected_outcome.trim(),
    })
  }

  useEffect(() => {
    if (dialog !== 'campaign') return
    const fieldId = campaignStep === 0 ? 'new-campaign-name' : 'new-campaign-budget'
    document.getElementById(fieldId)?.focus()
  }, [campaignStep, dialog])

  const panel = panelQuery.data as CampaignPanelDto | undefined
  const requests = requestsQuery.data?.results ?? []
  const kpis = panel?.kpis
  const dialogBusy = createMutation.isPending || requestMutation.isPending

  return (
    <PageLayout
      title="Campaigns"
      subtitle="Plan campaigns, review requests, and track recorded spend and lead outcomes."
      leading={<Megaphone className="text-nav-area-marketing size-5" aria-hidden="true" />}
      actionsInline
      actions={
        <div className="flex flex-wrap gap-2">
          {canCreate ? (
            <>
              <Button
                variant="outline"
                size="sm"
                aria-label="Request campaign"
                className="max-[480px]:text-caption max-[480px]:min-h-9 max-[480px]:px-3 max-[361px]:size-9 max-[361px]:px-0"
                leadingIcon={<Plus className="size-4" aria-hidden="true" />}
                onClick={() => {
                  setFormError('')
                  setDialog('request')
                }}
              >
                <ResponsivePageActionLabel full="Request campaign" compact="Request" />
              </Button>
              <Button
                size="sm"
                aria-label="New campaign"
                className="max-[480px]:text-caption max-[480px]:min-h-9 max-[480px]:px-3 max-[361px]:size-9 max-[361px]:px-0"
                leadingIcon={<Plus className="size-4" aria-hidden="true" />}
                onClick={openCampaignDialog}
              >
                <ResponsivePageActionLabel full="New campaign" compact="New" />
              </Button>
            </>
          ) : null}
        </div>
      }
    >
      <div className="space-y-5">
        {actionFeedback ? (
          <Alert
            tone={actionFeedback.tone}
            role={actionFeedback.tone === 'danger' ? 'alert' : 'status'}
          >
            {actionFeedback.message}
          </Alert>
        ) : null}
        <Card className="tablet:p-5 space-y-4 p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-caption text-nav-area-marketing font-semibold">
                Marketing &amp; Sales
              </p>
              <h2 className="text-h2 text-text-primary mt-1 font-semibold">
                {search.tab === 'requests' ? 'Campaign requests' : 'Campaign portfolio'}
              </h2>
            </div>
            <DropdownSelect
              aria-label="Campaign workspace section"
              value={search.tab}
              options={tabOptions}
              onChange={(tab) => updateSearch({ tab: tab as CampaignsSearch['tab'] })}
            />
          </div>
          <div className="tablet:grid-cols-2 wide:grid-cols-4 grid min-w-0 grid-cols-1 gap-3">
            <FormControl
              id="campaign-search"
              label={search.tab === 'requests' ? 'Search requests' : 'Search campaigns'}
            >
              <div className="relative">
                <Search
                  className="text-text-muted pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2"
                  aria-hidden="true"
                />
                <TextInput
                  value={searchValue}
                  onChange={(event) =>
                    setSearchState({ routeValue: search.q, value: event.currentTarget.value })
                  }
                  placeholder="Name, channel, division…"
                  className="pl-10"
                />
              </div>
            </FormControl>
            {search.tab === 'portfolio' ? (
              <>
                <FormControl id="campaign-status" label="Status">
                  <DropdownSelect
                    value={search.status}
                    options={statusOptions}
                    onChange={(value) =>
                      updateSearch({ status: value as CampaignsSearch['status'] })
                    }
                  />
                </FormControl>
                <FormControl id="campaign-channel" label="Channel">
                  <DropdownSelect
                    value={search.channel}
                    options={channelOptions}
                    onChange={(value) =>
                      updateSearch({ channel: value as CampaignsSearch['channel'] })
                    }
                  />
                </FormControl>
                <div className="grid min-w-0 grid-cols-1 gap-2 min-[361px]:grid-cols-2">
                  <FormControl id="campaign-period-start" label="From">
                    <DatePickerField
                      value={search.periodStart}
                      onValueChange={(periodStart) => updateSearch({ periodStart })}
                    />
                  </FormControl>
                  <FormControl id="campaign-period-end" label="Through">
                    <DatePickerField
                      value={search.periodEnd}
                      min={search.periodStart || undefined}
                      onValueChange={(periodEnd) => updateSearch({ periodEnd })}
                    />
                  </FormControl>
                </div>
              </>
            ) : (
              <div className="tablet:col-span-1 flex items-end">
                <p className="text-caption text-text-secondary">
                  Requests are reviewed and converted into campaigns from this queue.
                </p>
              </div>
            )}
          </div>
          {search.periodStart && search.periodEnd && search.periodStart > search.periodEnd ? (
            <Alert tone="warning">Choose an end date on or after the start date.</Alert>
          ) : null}
        </Card>

        {search.tab === 'portfolio' ? (
          <>
            {panel ? (
              <div className="tablet:grid-cols-2 wide:grid-cols-4 grid min-w-0 grid-cols-1 gap-3">
                <MarketingMetricCard
                  label="Campaigns"
                  value={count(kpis?.total_campaigns)}
                  detail={`${count(kpis?.active_campaigns)} active`}
                  icon={<Megaphone className="size-5" aria-hidden="true" />}
                />
                <MarketingMetricCard
                  label="Allocated budget"
                  value={money(kpis?.total_budget)}
                  detail="Recorded across matching campaigns"
                  icon={<Wallet className="size-5" aria-hidden="true" />}
                />
                <MarketingMetricCard
                  label="Recorded spend"
                  value={money(kpis?.total_spend)}
                  detail={`${kpis?.avg_budget_utilization_pct ?? 0}% of allocated budget`}
                  icon={<CalendarDays className="size-5" aria-hidden="true" />}
                />
                <MarketingMetricCard
                  label="Attributed leads"
                  value={count(kpis?.attributed_leads)}
                  detail={`${count(kpis?.qualified_leads)} qualified · ${count(kpis?.won_leads)} won`}
                  icon={<ArrowRight className="size-5" aria-hidden="true" />}
                />
              </div>
            ) : null}
            {panelQuery.isError && !panelQuery.data ? (
              <ErrorState
                title="Campaigns could not load"
                error={panelQuery.error}
                action={
                  <Button variant="outline" onClick={() => void panelQuery.refetch()}>
                    Try again
                  </Button>
                }
              />
            ) : panelQuery.isLoading && !panelQuery.data ? (
              <div className="tablet:grid-cols-2 grid gap-4">
                <Skeleton className="h-44" />
                <Skeleton className="h-44" />
                <Skeleton className="h-44" />
              </div>
            ) : (
              <>
                {panelQuery.isError ? (
                  <SectionErrorState
                    description="Campaign totals may be out of date."
                    error={panelQuery.error}
                  />
                ) : null}
                {panelQuery.isFetching && panelQuery.data ? (
                  <p className="text-caption text-text-secondary" role="status">
                    Updating campaign results…
                  </p>
                ) : null}
                {panel?.campaigns.length ? (
                  <div className="wide:grid-cols-2 grid min-w-0 grid-cols-1 gap-4">
                    {panel.campaigns.map((campaign) => (
                      <CampaignCard
                        key={campaign.id}
                        campaign={campaign}
                        canUpdate={canUpdate}
                        canDelete={canDelete}
                        onOpen={() =>
                          void navigate({
                            to: '/marketing/campaigns/$campaignId',
                            params: { campaignId: String(campaign.id) },
                            search: { tab: 'overview' },
                          })
                        }
                        onStatusChange={(status) =>
                          actionMutation.mutate({ type: 'status', id: campaign.id, value: status })
                        }
                        onDelete={() => {
                          setActionFeedback(null)
                          setDeleteTarget(campaign)
                        }}
                      />
                    ))}
                  </div>
                ) : (
                  <EmptyState
                    title={
                      search.q || search.status !== 'all' || search.channel !== 'all'
                        ? 'No campaigns match these filters'
                        : 'No campaigns yet'
                    }
                    description="Create a campaign to start tracking its plan, budget, and linked lead outcomes."
                    action={
                      canCreate ? (
                        <Button
                          onClick={openCampaignDialog}
                          leadingIcon={<Plus className="size-4" aria-hidden="true" />}
                        >
                          New campaign
                        </Button>
                      ) : undefined
                    }
                  />
                )}
                {panel?.data_notes?.length ? (
                  <Alert tone="info" title="How campaign results are calculated">
                    {panel.data_notes.map((note) => (
                      <p key={note}>{note}</p>
                    ))}
                  </Alert>
                ) : null}
              </>
            )}
          </>
        ) : (
          <>
            {requestsQuery.isError && !requestsQuery.data ? (
              <ErrorState
                title="Campaign requests could not load"
                error={requestsQuery.error}
                action={
                  <Button variant="outline" onClick={() => void requestsQuery.refetch()}>
                    Try again
                  </Button>
                }
              />
            ) : requestsQuery.isLoading && !requestsQuery.data ? (
              <div className="space-y-3">
                <Skeleton className="h-36" />
                <Skeleton className="h-36" />
              </div>
            ) : requests.length ? (
              <div className="space-y-3">
                {requests.map((item) => (
                  <CampaignRequestCard
                    key={item.id}
                    item={item}
                    canReview={canUpdate}
                    canConvert={canCreate}
                    busy={actionMutation.isPending}
                    onReview={() =>
                      actionMutation.mutate({
                        type: 'review',
                        id: item.id,
                        value: item.status === 'new' ? 'under_review' : 'approved',
                      })
                    }
                    onConvert={() => actionMutation.mutate({ type: 'convert', id: item.id })}
                  />
                ))}
              </div>
            ) : (
              <EmptyState
                title="No campaign requests"
                description="Requests submitted by the team will appear here for review."
                action={
                  canCreate ? (
                    <Button
                      variant="outline"
                      onClick={() => setDialog('request')}
                      leadingIcon={<Plus className="size-4" aria-hidden="true" />}
                    >
                      Request campaign
                    </Button>
                  ) : undefined
                }
              />
            )}
          </>
        )}
      </div>

      <Dialog
        open={dialog !== null}
        onOpenChange={(open) => {
          if (!open && !dialogBusy) cancelDialog()
        }}
        title={dialog === 'request' ? 'Request a campaign' : 'Create campaign'}
        description={
          dialog === 'request'
            ? 'Share the business need and intended outcome for review.'
            : `Step ${campaignStep + 1} of ${campaignSetupSteps.length} · ${campaignSetupSteps[campaignStep]?.label}.`
        }
        size="lg"
        fitContent
        closeOnBackdrop={false}
        dismissDisabled={dialogBusy}
        footer={
          dialog === 'campaign' ? (
            <CreationFlowActions>
              {campaignStep > 0 ? (
                <Button
                  variant="outline"
                  disabled={dialogBusy}
                  onClick={() => {
                    setFormError('')
                    setCampaignStep(0)
                  }}
                >
                  Back
                </Button>
              ) : null}
              <Button variant="outline" disabled={dialogBusy} onClick={cancelDialog}>
                Cancel
              </Button>
              {campaignStep === 0 ? (
                <Button
                  disabled={dialogBusy}
                  onClick={() => {
                    setFormError('')
                    if (!validateCampaignDetails()) return
                    setCampaignMaxStep(1)
                    setCampaignStep(1)
                  }}
                >
                  Continue
                </Button>
              ) : (
                <Button isLoading={dialogBusy} onClick={createCampaign}>
                  Create campaign
                </Button>
              )}
            </CreationFlowActions>
          ) : (
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="outline" disabled={dialogBusy} onClick={cancelDialog}>
                Cancel
              </Button>
              <Button isLoading={dialogBusy} onClick={createRequest}>
                Submit request
              </Button>
            </div>
          )
        }
      >
        <div className="space-y-4">
          {formError ? (
            <Alert tone="danger" role="alert" title="Check the form">
              {formError}
            </Alert>
          ) : null}
          {dialog === 'campaign' ? (
            <>
              <CreationFlowStepper
                ariaLabel="Campaign setup"
                steps={campaignSetupSteps}
                currentStep={campaignStep}
                maxSelectableStep={campaignMaxStep}
                onStepSelect={(step) => {
                  setFormError('')
                  setCampaignStep(step)
                }}
                variant="horizontal"
                hideDetailBelow480
              />
              {campaignStep === 0 ? (
                <FormSection className="space-y-4">
                  <FormControl
                    id="new-campaign-name"
                    label="Campaign name"
                    required
                    error={campaignErrors.name}
                  >
                    <TextInput
                      value={campaignForm.name}
                      maxLength={255}
                      onChange={(event) => updateCampaignField('name', event.currentTarget.value)}
                    />
                  </FormControl>
                  <FormControl id="new-campaign-description" label="Description">
                    <TextArea
                      value={campaignForm.description}
                      onChange={(event) =>
                        updateCampaignField('description', event.currentTarget.value)
                      }
                    />
                  </FormControl>
                  <div className="tablet:grid-cols-2 grid gap-3">
                    <FormControl id="new-campaign-channel" label="Channel" required>
                      <DropdownSelect
                        value={campaignForm.channel}
                        options={channelOptions.filter((option) => option.value !== 'all')}
                        onChange={(channel) => updateCampaignField('channel', channel)}
                      />
                    </FormControl>
                    <FormControl id="new-campaign-status" label="Status">
                      <DropdownSelect
                        value={campaignForm.status}
                        options={statusOptions.filter((option) =>
                          ['draft', 'active'].includes(option.value),
                        )}
                        onChange={(status) => updateCampaignField('status', status)}
                      />
                    </FormControl>
                  </div>
                </FormSection>
              ) : (
                <FormSection className="space-y-4">
                  <div className="tablet:grid-cols-2 grid gap-3">
                    <FormControl
                      id="new-campaign-budget"
                      label="Allocated budget (NGN)"
                      required
                      error={campaignErrors.budget_allocated}
                    >
                      <TextInput
                        type="number"
                        min="0"
                        step="1"
                        inputMode="decimal"
                        value={campaignForm.budget_allocated}
                        onChange={(event) =>
                          updateCampaignField('budget_allocated', event.currentTarget.value)
                        }
                      />
                    </FormControl>
                    <FormControl id="new-campaign-division" label="Division">
                      <TextInput
                        value={campaignForm.division}
                        placeholder="Optional"
                        onChange={(event) =>
                          updateCampaignField('division', event.currentTarget.value)
                        }
                      />
                    </FormControl>
                    <FormControl id="new-campaign-start" label="Start date">
                      <DatePickerField
                        value={campaignForm.start_date}
                        onValueChange={(start_date) =>
                          updateCampaignField('start_date', start_date)
                        }
                        clearable
                      />
                    </FormControl>
                    <FormControl
                      id="new-campaign-end"
                      label="End date"
                      error={campaignErrors.end_date}
                    >
                      <DatePickerField
                        value={campaignForm.end_date}
                        min={campaignForm.start_date || undefined}
                        onValueChange={(end_date) => updateCampaignField('end_date', end_date)}
                        clearable
                      />
                    </FormControl>
                  </div>
                </FormSection>
              )}
            </>
          ) : (
            <FormSection className="space-y-4">
              <FormControl id="request-title" label="Request title" required>
                <TextInput
                  value={requestForm.title}
                  maxLength={255}
                  onChange={(event) => {
                    const title = event.currentTarget.value
                    setRequestForm((current) => ({ ...current, title }))
                  }}
                />
              </FormControl>
              <FormControl id="request-problem" label="Business rationale" required>
                <TextArea
                  value={requestForm.problem}
                  onChange={(event) => {
                    const problem = event.currentTarget.value
                    setRequestForm((current) => ({ ...current, problem }))
                  }}
                />
              </FormControl>
              <div className="tablet:grid-cols-2 grid gap-3">
                <FormControl id="request-division" label="Division">
                  <TextInput
                    value={requestForm.division}
                    placeholder="Optional"
                    onChange={(event) => {
                      const division = event.currentTarget.value
                      setRequestForm((current) => ({ ...current, division }))
                    }}
                  />
                </FormControl>
                <FormControl id="request-priority" label="Priority">
                  <DropdownSelect
                    value={requestForm.priority}
                    options={[
                      { value: 'low', label: 'Low' },
                      { value: 'medium', label: 'Medium' },
                      { value: 'high', label: 'High' },
                      { value: 'critical', label: 'Critical' },
                    ]}
                    onChange={(priority) => setRequestForm((current) => ({ ...current, priority }))}
                  />
                </FormControl>
                <FormControl id="request-budget" label="Proposed budget (NGN)">
                  <TextInput
                    type="number"
                    min="0"
                    step="1"
                    inputMode="decimal"
                    value={requestForm.proposed_budget}
                    onChange={(event) => {
                      const proposed_budget = event.currentTarget.value
                      setRequestForm((current) => ({ ...current, proposed_budget }))
                    }}
                  />
                </FormControl>
                <FormControl id="request-needed" label="Needed by">
                  <DatePickerField
                    value={requestForm.needed_by}
                    onValueChange={(needed_by) =>
                      setRequestForm((current) => ({ ...current, needed_by }))
                    }
                    clearable
                  />
                </FormControl>
              </div>
              <FormControl id="request-audience" label="Audience">
                <TextInput
                  value={requestForm.audience}
                  onChange={(event) => {
                    const audience = event.currentTarget.value
                    setRequestForm((current) => ({ ...current, audience }))
                  }}
                />
              </FormControl>
              <FormControl id="request-outcome" label="Expected outcome">
                <TextInput
                  value={requestForm.expected_outcome}
                  onChange={(event) => {
                    const expected_outcome = event.currentTarget.value
                    setRequestForm((current) => ({ ...current, expected_outcome }))
                  }}
                />
              </FormControl>
            </FormSection>
          )}
        </div>
      </Dialog>
      <Dialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open && !actionMutation.isPending) setDeleteTarget(null)
        }}
        title="Delete campaign?"
        description="This removes the campaign and its linked workspace records. This action cannot be undone."
        size="sm"
        fitContent
        compactOnMobile
        dismissDisabled={actionMutation.isPending}
        footer={
          <div className="flex justify-end gap-2">
            <Button
              variant="outline"
              disabled={actionMutation.isPending}
              onClick={() => setDeleteTarget(null)}
            >
              Cancel
            </Button>
            <Button
              variant="danger"
              isLoading={actionMutation.isPending}
              disabled={!deleteTarget}
              onClick={() =>
                deleteTarget && actionMutation.mutate({ type: 'delete', id: deleteTarget.id })
              }
            >
              Delete campaign
            </Button>
          </div>
        }
      >
        <p className="text-body-sm text-text-primary font-semibold break-words">
          {deleteTarget?.name}
        </p>
      </Dialog>
    </PageLayout>
  )
}
