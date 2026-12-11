import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { useState } from 'react'
import {
  ArrowDownToLine,
  Building2,
  CalendarDays,
  Check,
  CircleDollarSign,
  FileUp,
  Handshake,
  Megaphone,
  Plus,
  Search,
  Send,
  UsersRound,
} from 'lucide-react'

import { authSessionQueryOptions, hasPermission } from '@/shared/auth/session'
import { ApiError } from '@/shared/api/api-error'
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
import { PageLayout } from '@/shared/ui/page-layout'
import { ResponsivePageActionLabel } from '@/shared/ui/page-header'
import { StatusChip, type StatusTone } from '@/shared/ui/status-chip'
import { useToast } from '@/shared/feedback/use-toast'

import {
  partnerPlacementApi,
  partnerPlacementQueryKeys,
  type MediaPlacement,
  type PartnerCommission,
  type PartnerMediaPlacementInput,
  type PartnerPortfolioItem,
  type PartnerReferral,
  type PartnerTaskReport,
  type PartnerWorkTask,
} from '../features/partner-placements/partner-placements.api'
import type { MarketingPartnerPortalSearch } from '../features/partner-placements/partner-portal.search'

const MAX_FILE_BYTES = 20 * 1024 * 1024
const MAX_PLACEMENT_FILES = 10

function actionErrorMessage(error: unknown, fallback: string) {
  if (error instanceof ApiError) return presentError(error, 'form-submit').message
  return error instanceof Error ? error.message : fallback
}

function money(value: number | string | null | undefined) {
  const amount = Number(value ?? 0)
  return Number.isFinite(amount)
    ? new Intl.NumberFormat('en-NG', {
        style: 'currency',
        currency: 'NGN',
        maximumFractionDigits: 0,
      }).format(amount)
    : 'Not available'
}

function dateLabel(value: string | null | undefined) {
  if (!value) return 'Not set'
  const date = new Date(`${value.slice(0, 10)}T00:00:00`)
  return Number.isNaN(date.valueOf())
    ? 'Not set'
    : date.toLocaleDateString('en-NG', { day: 'numeric', month: 'short', year: 'numeric' })
}

function dateTimeLabel(value: string | null | undefined) {
  if (!value) return 'Date not recorded'
  const date = new Date(value)
  return Number.isNaN(date.valueOf())
    ? 'Date not recorded'
    : date.toLocaleString('en-NG', {
        dateStyle: 'medium',
        timeStyle: 'short',
        timeZone: 'Africa/Lagos',
      })
}

function tone(status: string): StatusTone {
  if (['active', 'approved', 'paid', 'won'].includes(status)) return 'success'
  if (
    [
      'pending',
      'pending_verification',
      'assigned',
      'in_progress',
      'report_submitted',
      'expiring_soon',
      'submitted',
    ].includes(status)
  )
    return 'warning'
  if (['rejected', 'cancelled', 'expired', 'archived'].includes(status)) return 'danger'
  return 'neutral'
}

function reportTone(status: string): { label: string; tone: StatusTone } {
  if (status === 'submitted') return { label: 'Awaiting review', tone: 'warning' }
  if (status === 'approved') return { label: 'Approved', tone: 'success' }
  if (status === 'rejected') return { label: 'Changes requested', tone: 'danger' }
  return { label: status.replaceAll('_', ' '), tone: 'neutral' }
}

function cleanFilters<T extends Record<string, string | number | undefined>>(values: T): T {
  return Object.fromEntries(
    Object.entries(values).filter(([, value]) => value !== undefined && value !== ''),
  ) as T
}

function useMarketingAccess() {
  const session = useQuery(authSessionQueryOptions())
  const permissions = session.data?.permissions ?? {}
  const scope = `${session.data?.employee.id ?? 'no-user'}:${Object.entries(permissions)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, value]) => `${key}:${[...value].sort().join(',')}`)
    .join('|')}`
  return {
    scope,
    loading: session.isPending,
    canList: hasPermission(permissions, 'marketing_campaigns', 'list'),
    canCreate: hasPermission(permissions, 'marketing_campaigns', 'create'),
    canUpdate: hasPermission(permissions, 'marketing_campaigns', 'update'),
  }
}

function Stat({
  label,
  value,
  icon: Icon,
}: {
  label: string
  value: string
  icon: typeof UsersRound
}) {
  return (
    <Card className="flex min-h-32 min-w-0 flex-col p-4" elevation="sm">
      <span className="bg-nav-area-marketing-soft text-nav-area-marketing rounded-control flex size-9 items-center justify-center">
        <Icon className="size-4" aria-hidden="true" />
      </span>
      <p className="text-text-primary mt-3 min-w-0 text-lg leading-tight font-semibold [overflow-wrap:anywhere] break-words sm:text-xl">
        {value}
      </p>
      <p className="text-caption text-text-secondary mt-auto pt-1">{label}</p>
    </Card>
  )
}

function PageAccessError({ loading = false }: { loading?: boolean }) {
  if (loading) {
    return (
      <Card>
        <Skeleton className="h-8 w-48" />
        <Skeleton className="mt-3 h-5 w-full max-w-xl" />
      </Card>
    )
  }

  return (
    <Card>
      <EmptyState
        title="Marketing access required"
        description="Your account does not have permission to view these Marketing operations."
      />
    </Card>
  )
}

function PartnerSelector({
  partners,
  value,
  onChange,
  id = 'partner-select',
}: {
  partners: PartnerPortfolioItem[]
  value: string
  onChange: (value: string) => void
  id?: string
}) {
  return (
    <FormControl id={id} label="Partner" required>
      <DropdownSelect
        value={value}
        onChange={onChange}
        searchable
        options={[
          { value: '', label: 'Choose a partner' },
          ...partners
            .filter(
              (item) =>
                item.status === 'active' &&
                (item.partner_role === 'realtor' ||
                  ['surveyor', 'lawyer', 'consultant'].includes(item.partner_role)),
            )
            .map((item) => ({
              value: String(item.id),
              label: `${item.name} · ${item.partner_role.replaceAll('_', ' ')}`,
            })),
        ]}
      />
    </FormControl>
  )
}

export function MarketingPartnerPortfolioPage() {
  const access = useMarketingAccess()
  const [search, setSearch] = useState('')
  const [branchId, setBranchId] = useState('')
  const choices = useQuery({
    queryKey: partnerPlacementQueryKeys.placementChoices(access.scope),
    queryFn: ({ signal }) => partnerPlacementApi.placementChoices(signal),
    enabled: access.canList,
  })
  const filters = {
    search: search.trim(),
    ...(branchId ? { branch_id: Number(branchId) } : {}),
    limit: 100,
    offset: 0,
  }
  const portfolioQuery = useQuery({
    queryKey: partnerPlacementQueryKeys.portfolio(
      access.scope,
      search,
      branchId ? Number(branchId) : undefined,
    ),
    queryFn: ({ signal }) => partnerPlacementApi.portfolio(filters, signal),
    enabled: access.canList,
    staleTime: 60_000,
  })
  const items = portfolioQuery.data?.items ?? []
  const activeCount = items.filter((item) => item.status === 'active').length
  const totalLeads = items.reduce((total, item) => total + item.referred_leads, 0)
  const totalOpenTasks = items.reduce((total, item) => total + item.open_tasks, 0)
  const totalPending = items.reduce((total, item) => total + Number(item.pending_commission), 0)

  return (
    <PageLayout
      title="Partners & media"
      subtitle="Track partner contribution, referred business, assigned work, and commission activity."
      leading={
        <span className="bg-nav-area-marketing-soft text-nav-area-marketing rounded-control flex size-10 items-center justify-center">
          <UsersRound className="size-5" aria-hidden="true" />
        </span>
      }
      actionsInline
    >
      {!access.canList ? (
        <PageAccessError loading={access.loading} />
      ) : (
        <div className="space-y-5">
          <div className="tablet:grid-cols-2 desktop:grid-cols-4 grid grid-cols-2 gap-3">
            <Stat
              label="Active partners"
              value={portfolioQuery.isPending ? '—' : String(activeCount)}
              icon={UsersRound}
            />
            <Stat
              label="Referred leads"
              value={portfolioQuery.isPending ? '—' : String(totalLeads)}
              icon={Handshake}
            />
            <Stat
              label="Open assignments"
              value={portfolioQuery.isPending ? '—' : String(totalOpenTasks)}
              icon={Megaphone}
            />
            <Stat
              label="Pending commission"
              value={portfolioQuery.isPending ? '—' : money(totalPending)}
              icon={CircleDollarSign}
            />
          </div>
          <Card className="tablet:p-5 space-y-4 p-4" elevation="sm">
            <div className="tablet:grid-cols-[minmax(0,1.3fr)_minmax(14rem,0.7fr)] grid grid-cols-1 gap-3">
              <FormControl id="partner-search" label="Search partners">
                <div className="relative">
                  <Search
                    className="text-text-secondary pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2"
                    aria-hidden="true"
                  />
                  <TextInput
                    className="pl-9"
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="Name, email, or partner code"
                  />
                </div>
              </FormControl>
              <FormControl id="partner-branch-filter" label="Branch">
                <DropdownSelect
                  value={branchId}
                  onChange={setBranchId}
                  options={[
                    { value: '', label: 'All accessible branches' },
                    ...(choices.data?.branches ?? []).map((item) => ({
                      value: String(item.id),
                      label: item.name,
                    })),
                  ]}
                />
              </FormControl>
            </div>
          </Card>
          {portfolioQuery.isPending ? (
            <div className="space-y-3">
              {Array.from({ length: 4 }, (_, index) => (
                <Skeleton key={index} className="h-32" />
              ))}
            </div>
          ) : portfolioQuery.isError ? (
            <ErrorState
              title="Partner portfolio could not load"
              error={portfolioQuery.error}
              action={
                <Button variant="outline" onClick={() => void portfolioQuery.refetch()}>
                  Try again
                </Button>
              }
            />
          ) : items.length === 0 ? (
            <Card>
              <EmptyState
                title="No partners match these filters"
                description="Clear the search or branch filter, or create a partner from the canonical Partners workspace."
              />
            </Card>
          ) : (
            <div className="space-y-3">
              <Card className="flex flex-wrap items-center justify-between gap-2" elevation="sm">
                <div>
                  <h2 className="text-label text-text-primary font-semibold">Partner portfolio</h2>
                  <p className="text-caption text-text-secondary mt-1">
                    {portfolioQuery.data?.count ?? items.length} records in your access scope
                  </p>
                </div>
                <a
                  className="text-caption text-nav-area-marketing hover:underline"
                  href="/company/partners"
                >
                  Manage partner accounts
                </a>
              </Card>
              <div className="space-y-3">
                {items.map((item) => (
                  <article
                    key={item.id}
                    className="border-border-subtle bg-surface hover:border-primary/25 desktop:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] desktop:items-center shadow-elevation-sm hover:shadow-elevation-md grid min-w-0 gap-4 rounded-2xl border p-4 transition-[border-color,box-shadow] sm:p-5"
                  >
                    <div className="flex min-w-0 items-start gap-3">
                      <span className="bg-primary-subtle text-primary flex size-10 shrink-0 items-center justify-center rounded-xl">
                        <UsersRound className="size-5" aria-hidden="true" />
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-text-primary text-label min-w-0 font-semibold break-words">
                            {item.name}
                          </h3>
                          <StatusChip
                            dense
                            label={item.status.replaceAll('_', ' ')}
                            tone={tone(item.status)}
                          />
                        </div>
                        <p className="text-caption text-text-secondary mt-1 break-all">
                          {item.email}
                        </p>
                        <p className="text-caption text-text-secondary mt-1">
                          {item.partner_role.replaceAll('_', ' ')} ·{' '}
                          {item.primary_branch_name || 'Branch not assigned'}
                          {item.code ? ` · ${item.code}` : ''}
                        </p>
                      </div>
                    </div>
                    <dl className="text-caption rounded-control bg-surface-muted grid min-w-0 grid-cols-2 gap-x-4 gap-y-3 p-3">
                      <div>
                        <dt className="text-text-secondary">Leads · won</dt>
                        <dd className="text-text-primary mt-0.5 font-semibold">
                          {item.referred_leads} · {item.won_leads}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-text-secondary">Closed revenue</dt>
                        <dd className="text-text-primary mt-0.5 font-semibold">
                          {money(item.closed_revenue)}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-text-secondary">Open tasks</dt>
                        <dd className="text-text-primary mt-0.5 font-semibold">
                          {item.open_tasks}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-text-secondary">Commission pending / paid</dt>
                        <dd className="text-text-primary mt-0.5 font-semibold [overflow-wrap:anywhere] break-words">
                          {money(item.pending_commission)} / {money(item.paid_commission)}
                        </dd>
                      </div>
                    </dl>
                    <a
                      className="text-caption border-border-subtle text-text-primary focus-visible:shadow-focus-ring rounded-control desktop:w-auto inline-flex min-h-10 w-full items-center justify-center border px-3 font-semibold"
                      href={`/company/partners/${item.id}?tab=contacts`}
                    >
                      Open account
                    </a>
                  </article>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </PageLayout>
  )
}

const emptyPlacement: PartnerMediaPlacementInput = {
  placement_type: '',
  name: '',
  vendor: '',
  location: '',
  ownership: 'rented',
  amount_paid: 0,
  start_date: '',
  end_date: '',
  status: 'active',
  campaign_id: null,
  branch_id: null,
  division: '',
  notes: '',
}

export function MarketingMediaRegisterPage() {
  const access = useMarketingAccess()
  const client = useQueryClient()
  const { showToast } = useToast()
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const [type, setType] = useState('')
  const [branchId, setBranchId] = useState('')
  const [dialogOpen, setDialogOpen] = useState(false)
  const [selected, setSelected] = useState<MediaPlacement | null>(null)
  const [form, setForm] = useState<PartnerMediaPlacementInput>(emptyPlacement)
  const [evidence, setEvidence] = useState<File[]>([])
  const [evidenceError, setEvidenceError] = useState('')
  const [formError, setFormError] = useState('')
  const choicesQuery = useQuery({
    queryKey: partnerPlacementQueryKeys.placementChoices(access.scope),
    queryFn: ({ signal }) => partnerPlacementApi.placementChoices(signal),
    enabled: access.canList,
  })
  const filter = cleanFilters({
    search: search.trim(),
    status: status || undefined,
    placement_type: type || undefined,
    branch_id: branchId ? Number(branchId) : undefined,
    limit: 50,
    offset: 0,
  })
  const filterKey = JSON.stringify(filter)
  const listQuery = useQuery({
    queryKey: partnerPlacementQueryKeys.placements(access.scope, filterKey),
    queryFn: ({ signal }) => partnerPlacementApi.placements(filter, signal),
    enabled: access.canList,
    staleTime: 60_000,
  })
  const dashboardQuery = useQuery({
    queryKey: partnerPlacementQueryKeys.placementDashboard(access.scope, filterKey),
    queryFn: ({ signal }) => partnerPlacementApi.placementDashboard(filter, signal),
    enabled: access.canList,
    staleTime: 60_000,
  })
  const invalidate = async () =>
    client.invalidateQueries({ queryKey: partnerPlacementQueryKeys.root })
  const saveMutation = useMutation({
    mutationFn: async () => {
      if (!form.name.trim()) throw new Error('Enter a placement name.')
      if (!form.end_date) throw new Error('Choose the placement end date.')
      if (evidence.length > MAX_PLACEMENT_FILES) {
        throw new Error(`Attach no more than ${MAX_PLACEMENT_FILES} files.`)
      }
      if (evidence.some((file) => file.size <= 0 || file.size > MAX_FILE_BYTES)) {
        throw new Error('Each file must be larger than 0 bytes and no larger than 20 MB.')
      }
      const saved = selected
        ? await partnerPlacementApi.updatePlacement(selected.id, form)
        : await partnerPlacementApi.createPlacement(form)
      let evidenceUploadError = ''
      if (evidence.length) {
        try {
          await partnerPlacementApi.uploadPlacementEvidence(saved.id, evidence)
        } catch (error) {
          evidenceUploadError = actionErrorMessage(error, 'The evidence could not be uploaded.')
        }
      }
      return {
        evidenceUploadError,
        evidenceCount: evidence.length,
        isUpdate: Boolean(selected),
      }
    },
    onSuccess: async ({ evidenceUploadError, evidenceCount, isUpdate }) => {
      setDialogOpen(false)
      setSelected(null)
      setEvidence([])
      setEvidenceError('')
      await invalidate()
      showToast({
        title: evidenceUploadError
          ? 'Placement saved; evidence upload failed'
          : isUpdate
            ? 'Placement updated'
            : 'Placement recorded',
        description: evidenceUploadError
          ? `${evidenceUploadError} Edit the placement to retry the evidence upload.`
          : evidenceCount
            ? 'Placement and supporting evidence have been saved.'
            : 'Media register is up to date.',
        tone: evidenceUploadError ? 'warning' : 'success',
      })
    },
  })
  const openCreate = () => {
    setSelected(null)
    setForm(emptyPlacement)
    setEvidence([])
    setEvidenceError('')
    setFormError('')
    saveMutation.reset()
    setDialogOpen(true)
  }
  const openEdit = (item: MediaPlacement) => {
    setSelected(item)
    setForm({
      placement_type: item.placement_type,
      name: item.name,
      vendor: item.vendor,
      location: item.location,
      ownership: item.ownership,
      amount_paid: Number(item.amount_paid),
      start_date: item.start_date ?? '',
      end_date: item.end_date,
      status: item.status,
      campaign_id: item.campaign_id,
      branch_id: item.branch_id,
      division: item.division,
      notes: item.notes,
    })
    setEvidence([])
    setEvidenceError('')
    setFormError('')
    saveMutation.reset()
    setDialogOpen(true)
  }
  const data = listQuery.data
  const items = data?.items ?? []
  const choices = choicesQuery.data

  return (
    <PageLayout
      title="Media placements"
      subtitle="Track traditional media inventory, cost, campaign use, and expiry with private supporting evidence."
      leading={
        <span className="bg-nav-area-marketing-soft text-nav-area-marketing rounded-control flex size-10 items-center justify-center">
          <Building2 className="size-5" aria-hidden="true" />
        </span>
      }
      actionsInline
      actions={
        access.canCreate ? (
          <Button
            size="sm"
            aria-label="Create media placement"
            className="max-[480px]:text-caption max-[480px]:min-h-9 max-[480px]:px-3 max-[361px]:size-9 max-[361px]:px-0"
            onClick={openCreate}
            leadingIcon={<Plus className="size-4" aria-hidden="true" />}
          >
            <ResponsivePageActionLabel full="New placement" compact="New" />
          </Button>
        ) : undefined
      }
    >
      {!access.canList ? (
        <PageAccessError loading={access.loading} />
      ) : (
        <div className="space-y-5">
          <div className="tablet:grid-cols-3 desktop:grid-cols-5 grid grid-cols-2 gap-3">
            <Stat
              label="Placements"
              value={
                dashboardQuery.isPending
                  ? '—'
                  : String(dashboardQuery.data?.kpis.total_placements ?? 0)
              }
              icon={Building2}
            />
            <Stat
              label="Active"
              value={
                dashboardQuery.isPending
                  ? '—'
                  : String(dashboardQuery.data?.kpis.active_placements ?? 0)
              }
              icon={Check}
            />
            <Stat
              label="Expiring soon"
              value={
                dashboardQuery.isPending
                  ? '—'
                  : String(dashboardQuery.data?.kpis.expiring_soon ?? 0)
              }
              icon={CalendarDays}
            />
            <Stat
              label="Expired"
              value={
                dashboardQuery.isPending ? '—' : String(dashboardQuery.data?.kpis.expired ?? 0)
              }
              icon={CalendarDays}
            />
            <Stat
              label="Total spend"
              value={dashboardQuery.isPending ? '—' : money(dashboardQuery.data?.kpis.total_spend)}
              icon={CircleDollarSign}
            />
          </div>
          <Card className="tablet:p-5 space-y-4 p-4" elevation="sm">
            <div className="tablet:grid-cols-2 desktop:grid-cols-4 grid grid-cols-1 gap-3">
              <FormControl id="placement-search" label="Search placements">
                <TextInput
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Name, vendor, location"
                />
              </FormControl>
              <FormControl id="placement-type" label="Media type">
                <DropdownSelect
                  value={type}
                  onChange={setType}
                  options={[
                    { value: '', label: 'All media types' },
                    ...(choices?.placement_types ?? []).map((item) => ({
                      value: item.value,
                      label: item.label,
                    })),
                  ]}
                />
              </FormControl>
              <FormControl id="placement-status" label="Expiry / status">
                <DropdownSelect
                  value={status}
                  onChange={setStatus}
                  options={[
                    { value: '', label: 'All states' },
                    { value: 'active', label: 'Active' },
                    { value: 'expiring_soon', label: 'Expiring soon' },
                    { value: 'expired', label: 'Expired' },
                    ...(choices?.statuses ?? []).map((item) => ({
                      value: item.value,
                      label: item.label,
                    })),
                  ]}
                />
              </FormControl>
              <FormControl id="placement-branch" label="Branch">
                <DropdownSelect
                  value={branchId}
                  onChange={setBranchId}
                  options={[
                    { value: '', label: 'All accessible branches' },
                    ...(choices?.branches ?? []).map((item) => ({
                      value: String(item.id),
                      label: item.name,
                    })),
                  ]}
                />
              </FormControl>
            </div>
            <div className="flex justify-end">
              <a
                className="text-caption text-nav-area-marketing inline-flex min-h-10 items-center gap-2 font-semibold"
                href={`/api/v1${partnerPlacementApi.exportPlacementsUrl(filter)}`}
              >
                <ArrowDownToLine className="size-4" aria-hidden="true" />
                Export filtered CSV
              </a>
            </div>
          </Card>
          {listQuery.isPending ? (
            <div className="space-y-3">
              {Array.from({ length: 3 }, (_, index) => (
                <Skeleton key={index} className="h-32" />
              ))}
            </div>
          ) : listQuery.isError ? (
            <ErrorState
              title="Media register could not load"
              error={listQuery.error}
              action={
                <Button variant="outline" onClick={() => void listQuery.refetch()}>
                  Try again
                </Button>
              }
            />
          ) : items.length === 0 ? (
            <Card>
              <EmptyState
                title="No placements match these filters"
                description="Create a placement to start tracking traditional media and expiry dates."
                action={
                  access.canCreate ? <Button onClick={openCreate}>New placement</Button> : undefined
                }
              />
            </Card>
          ) : (
            <div className="space-y-3">
              <Card className="p-4 sm:px-5" elevation="sm">
                <h2 className="text-label text-text-primary font-semibold">Placement register</h2>
                <p className="text-caption text-text-secondary mt-1">
                  {data?.count ?? items.length} placements in your scope
                </p>
              </Card>
              <div className="space-y-3">
                {items.map((item) => (
                  <article
                    key={item.id}
                    className="border-border-subtle bg-surface hover:border-primary/25 desktop:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] desktop:items-center shadow-elevation-sm hover:shadow-elevation-md grid min-w-0 gap-4 rounded-2xl border p-4 transition-[border-color,box-shadow] sm:p-5"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-text-primary text-label font-semibold break-words">
                          {item.name}
                        </h3>
                        <StatusChip
                          dense
                          label={item.expiry_state.replaceAll('_', ' ')}
                          tone={tone(item.expiry_state)}
                        />
                      </div>
                      <p className="text-caption text-text-secondary mt-1">
                        {item.placement_type_display} · {item.ownership_display} ·{' '}
                        {item.placement_code}
                      </p>
                      <p className="text-caption text-text-secondary mt-1 break-words">
                        {[item.vendor, item.location, item.branch_name, item.campaign_name]
                          .filter(Boolean)
                          .join(' · ') || 'No vendor, location, branch, or campaign recorded'}
                      </p>
                    </div>
                    <dl className="text-caption rounded-control bg-surface-muted grid min-w-0 grid-cols-2 gap-x-3 gap-y-3 p-3">
                      <div>
                        <dt className="text-text-secondary">Spend</dt>
                        <dd className="text-text-primary mt-0.5 font-semibold break-words">
                          {money(item.amount_paid)}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-text-secondary">End date</dt>
                        <dd className="text-text-primary mt-0.5 font-semibold">
                          {dateLabel(item.end_date)}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-text-secondary">Time left</dt>
                        <dd className="text-text-primary mt-0.5 font-semibold break-words">
                          {item.days_remaining < 0
                            ? `${Math.abs(item.days_remaining)} days overdue`
                            : `${item.days_remaining} days`}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-text-secondary">Evidence</dt>
                        <dd className="text-text-primary mt-0.5 font-semibold">
                          {item.evidence.length} file{item.evidence.length === 1 ? '' : 's'}
                        </dd>
                      </div>
                    </dl>
                    <div className="desktop:justify-end flex min-w-0 flex-wrap gap-2">
                      {item.evidence.map((file) => (
                        <a
                          key={file.id}
                          className="text-caption border-border-subtle rounded-control inline-flex min-h-9 max-w-full min-w-0 items-center gap-2 border px-2.5"
                          href={file.download_url}
                          target="_blank"
                          rel="noreferrer"
                          aria-label={`Download ${file.original_filename || 'evidence file'}`}
                          title={file.original_filename}
                        >
                          <ArrowDownToLine className="size-4 shrink-0" aria-hidden="true" />
                          <span className="max-w-48 truncate">
                            {file.original_filename || 'Evidence file'}
                          </span>
                        </a>
                      ))}
                      {access.canUpdate ? (
                        <Button
                          size="sm"
                          variant="outline"
                          className="desktop:w-auto w-full"
                          onClick={() => openEdit(item)}
                        >
                          Edit
                        </Button>
                      ) : null}
                    </div>
                  </article>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
      <Dialog
        open={dialogOpen}
        onOpenChange={(open) => {
          if (!saveMutation.isPending) setDialogOpen(open)
        }}
        title={selected ? 'Edit media placement' : 'Record media placement'}
        description="Track the placement, its campaign and branch context, and attach private evidence."
        size="lg"
        fitContent
        compactOnMobile
        dismissDisabled={saveMutation.isPending}
        footer={
          <div className="flex justify-end gap-2">
            <Button
              variant="outline"
              disabled={saveMutation.isPending}
              onClick={() => setDialogOpen(false)}
            >
              Cancel
            </Button>
            <Button
              isLoading={saveMutation.isPending}
              disabled={
                saveMutation.isPending ||
                Boolean(evidenceError) ||
                !form.name.trim() ||
                !form.placement_type ||
                !form.end_date
              }
              onClick={() => {
                setFormError('')
                saveMutation.mutate()
              }}
            >
              {selected ? 'Save placement' : 'Create placement'}
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          {formError || evidenceError || saveMutation.isError ? (
            <Alert tone="danger" role="alert">
              {formError ||
                evidenceError ||
                (saveMutation.error
                  ? actionErrorMessage(saveMutation.error, 'The placement could not be saved.')
                  : undefined) ||
                'The placement could not be saved.'}
            </Alert>
          ) : null}
          <FormSection className="space-y-4">
            <div className="tablet:grid-cols-2 grid grid-cols-1 gap-3">
              <FormControl id="placement-name" label="Placement name" required>
                <TextInput
                  value={form.name}
                  onChange={(event) => setForm({ ...form, name: event.target.value })}
                />
              </FormControl>
              <FormControl id="placement-kind" label="Media type" required>
                <DropdownSelect
                  value={form.placement_type}
                  onChange={(value) => setForm({ ...form, placement_type: value })}
                  options={[
                    { value: '', label: 'Choose a type' },
                    ...(choices?.placement_types ?? []).map((item) => ({
                      value: item.value,
                      label: item.label,
                    })),
                  ]}
                />
              </FormControl>
              <FormControl id="placement-vendor" label="Vendor">
                <TextInput
                  value={form.vendor}
                  onChange={(event) => setForm({ ...form, vendor: event.target.value })}
                />
              </FormControl>
              <FormControl id="placement-location" label="Location">
                <TextInput
                  value={form.location}
                  onChange={(event) => setForm({ ...form, location: event.target.value })}
                />
              </FormControl>
              <FormControl id="placement-ownership" label="Ownership">
                <DropdownSelect
                  value={form.ownership ?? 'rented'}
                  onChange={(value) => setForm({ ...form, ownership: value })}
                  options={
                    choices?.ownerships ?? [
                      { value: 'owned', label: 'Owned' },
                      { value: 'rented', label: 'Rented' },
                    ]
                  }
                />
              </FormControl>
              <FormControl id="placement-amount" label="Amount paid (NGN)">
                <TextInput
                  type="number"
                  min="0"
                  step="0.01"
                  value={String(form.amount_paid ?? 0)}
                  onChange={(event) =>
                    setForm({ ...form, amount_paid: Number(event.target.value) })
                  }
                />
              </FormControl>
              <FormControl id="placement-start" label="Start date">
                <DatePickerField
                  id="placement-start"
                  value={form.start_date ?? ''}
                  onValueChange={(start_date) => setForm({ ...form, start_date })}
                  max={form.end_date || undefined}
                  clearable
                  placeholder="Choose start date"
                />
              </FormControl>
              <FormControl id="placement-end" label="End date" required>
                <DatePickerField
                  id="placement-end"
                  value={form.end_date}
                  onValueChange={(end_date) => setForm({ ...form, end_date })}
                  min={form.start_date || undefined}
                  placeholder="Choose end date"
                  required
                />
              </FormControl>
              <FormControl id="placement-branch-select" label="Branch">
                <DropdownSelect
                  value={form.branch_id ? String(form.branch_id) : ''}
                  onChange={(value) =>
                    setForm({ ...form, branch_id: value ? Number(value) : null })
                  }
                  options={[
                    { value: '', label: 'No branch' },
                    ...(choices?.branches ?? []).map((item) => ({
                      value: String(item.id),
                      label: item.name,
                    })),
                  ]}
                />
              </FormControl>
              <FormControl id="placement-campaign-select" label="Campaign">
                <DropdownSelect
                  value={form.campaign_id ? String(form.campaign_id) : ''}
                  onChange={(value) =>
                    setForm({ ...form, campaign_id: value ? Number(value) : null })
                  }
                  options={[
                    { value: '', label: 'No campaign' },
                    ...(choices?.campaigns ?? []).map((item) => ({
                      value: String(item.id),
                      label: item.name,
                    })),
                  ]}
                  searchable
                />
              </FormControl>
            </div>
            <FormControl id="placement-notes" label="Notes">
              <TextArea
                rows={3}
                value={form.notes ?? ''}
                onChange={(event) => setForm({ ...form, notes: event.target.value })}
              />
            </FormControl>
            <FormControl
              id="placement-evidence"
              label="Supporting evidence"
              description={`Private files, up to ${MAX_PLACEMENT_FILES} files and 20 MB each. Evidence is only accessible to staff within placement scope.`}
            >
              <input
                className="text-body-sm file:bg-nav-area-marketing-soft file:text-nav-area-marketing border-border-subtle bg-surface text-text-primary focus-visible:shadow-focus-ring rounded-control file:rounded-control block min-h-11 w-full max-w-full min-w-0 border p-2 file:mr-3 file:border-0 file:px-3 file:py-1.5 file:font-semibold"
                type="file"
                multiple
                accept="image/*,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.csv,.txt,.webp,.gif"
                onChange={(event) => {
                  const selectedFiles = Array.from(event.target.files ?? [])
                  setEvidence(selectedFiles)
                  setEvidenceError(
                    selectedFiles.length > MAX_PLACEMENT_FILES
                      ? `Attach no more than ${MAX_PLACEMENT_FILES} files.`
                      : selectedFiles.some((file) => file.size <= 0 || file.size > MAX_FILE_BYTES)
                        ? 'Each file must be larger than 0 bytes and no larger than 20 MB.'
                        : '',
                  )
                }}
              />
            </FormControl>
            {evidence.length ? (
              <p className="text-caption text-text-secondary">
                {evidence.map((file) => file.name).join(' · ')}
              </p>
            ) : null}
          </FormSection>
        </div>
      </Dialog>
    </PageLayout>
  )
}

export function MarketingRealtorNetworkPage() {
  const access = useMarketingAccess()
  const client = useQueryClient()
  const { showToast } = useToast()
  const [search, setSearch] = useState('')
  const [branchId, setBranchId] = useState('')
  const [selectedPartner, setSelectedPartner] = useState('')
  const [dialog, setDialog] = useState<'referral' | 'commission' | 'pay' | null>(null)
  const [selectedCommission, setSelectedCommission] = useState<PartnerCommission | null>(null)
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [email, setEmail] = useState('')
  const [amount, setAmount] = useState('')
  const [rate, setRate] = useState('')
  const [paymentReference, setPaymentReference] = useState('')
  const [note, setNote] = useState('')
  const choicesQuery = useQuery({
    queryKey: partnerPlacementQueryKeys.placementChoices(access.scope),
    queryFn: ({ signal }) => partnerPlacementApi.placementChoices(signal),
    enabled: access.canList,
  })
  const portfolioQuery = useQuery({
    queryKey: partnerPlacementQueryKeys.portfolio(access.scope, ''),
    queryFn: ({ signal }) => partnerPlacementApi.portfolio({ limit: 100, offset: 0 }, signal),
    enabled: access.canList,
    staleTime: 60_000,
  })
  const partners = (portfolioQuery.data?.items ?? []).filter(
    (item) => item.partner_role === 'realtor' && item.status === 'active',
  )
  const filters = cleanFilters({
    partner_id: selectedPartner ? Number(selectedPartner) : undefined,
    branch_id: branchId ? Number(branchId) : undefined,
    search: search.trim(),
    limit: 50,
    offset: 0,
  })
  const filterKey = JSON.stringify(filters)
  const referralsQuery = useQuery({
    queryKey: partnerPlacementQueryKeys.referrals(access.scope, filterKey),
    queryFn: ({ signal }) => partnerPlacementApi.referrals(filters, signal),
    enabled: access.canList,
    staleTime: 60_000,
  })
  const commissionsQuery = useQuery({
    queryKey: partnerPlacementQueryKeys.commissions(access.scope, filterKey),
    queryFn: ({ signal }) =>
      partnerPlacementApi.commissions(
        { partner_id: selectedPartner ? Number(selectedPartner) : undefined, limit: 50, offset: 0 },
        signal,
      ),
    enabled: access.canList,
    staleTime: 60_000,
  })
  const invalidate = async () =>
    client.invalidateQueries({ queryKey: partnerPlacementQueryKeys.root })
  const referralMutation = useMutation({
    mutationFn: () =>
      partnerPlacementApi.createReferral({
        partner_id: Number(selectedPartner),
        full_name: name.trim(),
        phone: phone.trim(),
        email: email.trim(),
        branch_id: Number(branchId),
      }),
    onSuccess: async () => {
      setDialog(null)
      setName('')
      setPhone('')
      setEmail('')
      await invalidate()
      showToast({
        title: 'Referral recorded',
        description: 'The Realtor referral is now linked to this partner.',
        tone: 'success',
      })
    },
  })
  const commissionMutation = useMutation({
    mutationFn: () =>
      partnerPlacementApi.createCommission({
        partner_id: Number(selectedPartner),
        amount_basis: Number(amount),
        commission_rate: rate ? Number(rate) : undefined,
        note: note.trim(),
      }),
    onSuccess: async () => {
      setDialog(null)
      setAmount('')
      setRate('')
      setNote('')
      await invalidate()
      showToast({
        title: 'Commission recorded',
        description: 'The commission is awaiting verification.',
        tone: 'success',
      })
    },
  })
  const commissionDecision = useMutation({
    mutationFn: ({
      commissionId,
      action,
      reason,
    }: {
      commissionId: number
      action: 'approve' | 'reject'
      reason: string
    }) => partnerPlacementApi.decideCommission(commissionId, action, reason),
    onSuccess: async () => {
      await invalidate()
      showToast({
        title: 'Commission updated',
        description: 'The commission decision has been recorded.',
        tone: 'success',
      })
    },
  })
  const payMutation = useMutation({
    mutationFn: () =>
      partnerPlacementApi.payCommission(selectedCommission!.id, {
        payment_reference: paymentReference.trim(),
        note: note.trim(),
      }),
    onSuccess: async () => {
      setDialog(null)
      setSelectedCommission(null)
      setPaymentReference('')
      setNote('')
      await invalidate()
      showToast({
        title: 'Payment recorded',
        description: 'The commission is marked as paid with an audit reference.',
        tone: 'success',
      })
    },
  })
  const referrals = referralsQuery.data?.items ?? []
  const commissions = commissionsQuery.data?.items ?? []
  const error = commissionDecision.error

  return (
    <PageLayout
      title="Realtor network"
      subtitle="Review partner referrals and manually manage commission verification and payment."
      leading={
        <span className="bg-nav-area-marketing-soft text-nav-area-marketing rounded-control flex size-10 items-center justify-center">
          <Handshake className="size-5" aria-hidden="true" />
        </span>
      }
      actionsInline
      actions={
        <div className="flex flex-wrap gap-2">
          {access.canCreate ? (
            <>
              <Button
                size="sm"
                variant="outline"
                aria-label="Record referral"
                className="max-[480px]:text-caption max-[480px]:min-h-9 max-[480px]:px-3 max-[361px]:size-9 max-[361px]:px-0"
                onClick={() => {
                  setDialog('referral')
                  setSelectedPartner('')
                  setNote('')
                  referralMutation.reset()
                }}
                leadingIcon={<Handshake className="size-4" aria-hidden="true" />}
              >
                <ResponsivePageActionLabel full="Record referral" compact="Referral" />
              </Button>
              <Button
                size="sm"
                aria-label="Add commission"
                className="max-[480px]:text-caption max-[480px]:min-h-9 max-[480px]:px-3 max-[361px]:size-9 max-[361px]:px-0"
                onClick={() => {
                  setDialog('commission')
                  setSelectedPartner('')
                  setNote('')
                  commissionMutation.reset()
                }}
                leadingIcon={<CircleDollarSign className="size-4" aria-hidden="true" />}
              >
                <ResponsivePageActionLabel full="Add commission" compact="Commission" />
              </Button>
            </>
          ) : null}
        </div>
      }
    >
      {!access.canList ? (
        <PageAccessError loading={access.loading} />
      ) : (
        <div className="space-y-5">
          {error ? (
            <Alert tone="danger" role="alert">
              {actionErrorMessage(error, 'The partner action could not be completed.')}
            </Alert>
          ) : null}
          <div className="tablet:grid-cols-2 desktop:grid-cols-4 grid grid-cols-2 gap-3">
            <Stat
              label="Active Realtors"
              value={portfolioQuery.isPending ? '—' : String(partners.length)}
              icon={UsersRound}
            />
            <Stat
              label="Referrals"
              value={
                referralsQuery.isPending
                  ? '—'
                  : String(referralsQuery.data?.count ?? referrals.length)
              }
              icon={Handshake}
            />
            <Stat
              label="Pending verification"
              value={
                commissionsQuery.isPending
                  ? '—'
                  : String(
                      commissions.filter((item) => item.status === 'pending_verification').length,
                    )
              }
              icon={CircleDollarSign}
            />
            <Stat
              label="Paid commissions"
              value={
                commissionsQuery.isPending
                  ? '—'
                  : money(
                      commissions
                        .filter((item) => item.status === 'paid')
                        .reduce((sum, item) => sum + Number(item.commission_due), 0),
                    )
              }
              icon={Check}
            />
          </div>
          <Card
            className="tablet:grid-cols-2 desktop:grid-cols-3 grid grid-cols-1 gap-3 p-4"
            elevation="sm"
          >
            <PartnerSelector
              partners={partners}
              value={selectedPartner}
              onChange={setSelectedPartner}
              id="realtor-filter"
            />
            <FormControl id="realtor-branch-filter" label="Branch">
              <DropdownSelect
                value={branchId}
                onChange={setBranchId}
                options={[
                  { value: '', label: 'All accessible branches' },
                  ...(choicesQuery.data?.branches ?? []).map((item) => ({
                    value: String(item.id),
                    label: item.name,
                  })),
                ]}
              />
            </FormControl>
            <FormControl id="realtor-search" label="Search referrals">
              <TextInput
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Name, phone, or email"
              />
            </FormControl>
          </Card>
          <div className="space-y-3">
            <Card className="p-4 sm:px-5" elevation="sm">
              <h2 className="text-label text-text-primary font-semibold">Referred leads</h2>
              <p className="text-caption text-text-secondary mt-1">
                Referrals remain governed by the canonical lead workflow.
              </p>
            </Card>
            {referralsQuery.isPending ? (
              <div className="space-y-3">
                {Array.from({ length: 2 }, (_, index) => (
                  <Skeleton key={index} className="h-36 rounded-2xl" />
                ))}
              </div>
            ) : referralsQuery.isError ? (
              <Card>
                <SectionErrorState
                  error={referralsQuery.error}
                  onRetry={() => void referralsQuery.refetch()}
                />
              </Card>
            ) : referrals.length === 0 ? (
              <Card>
                <EmptyState
                  title="No referrals found"
                  description="Choose a Realtor and branch filter, or record a new referral."
                />
              </Card>
            ) : (
              <div className="space-y-3">
                {referrals.map((item) => (
                  <ReferralRow key={item.id} item={item} />
                ))}
              </div>
            )}
          </div>
          <Card className="overflow-hidden p-0" elevation="sm">
            <div className="border-border-subtle flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3 sm:px-5">
              <div>
                <h2 className="text-label text-text-primary font-semibold">Commission register</h2>
                <p className="text-caption text-text-secondary mt-1">
                  Every decision and payment reference is retained.
                </p>
              </div>
              <StatusChip label={`${commissions.length} shown`} tone="info" />
            </div>
            {commissionsQuery.isPending ? (
              <div className="space-y-3 p-4">
                {Array.from({ length: 2 }, (_, index) => (
                  <Skeleton key={index} className="h-24" />
                ))}
              </div>
            ) : commissionsQuery.isError ? (
              <div className="p-4">
                <SectionErrorState
                  error={commissionsQuery.error}
                  onRetry={() => void commissionsQuery.refetch()}
                />
              </div>
            ) : commissions.length === 0 ? (
              <div className="p-4">
                <EmptyState
                  title="No commissions recorded"
                  description="Record a commission only after verifying the partner referral and agreed basis."
                />
              </div>
            ) : (
              <div className="divide-border-subtle divide-y">
                {commissions.map((item) => (
                  <CommissionRow
                    key={item.id}
                    item={item}
                    canUpdate={access.canUpdate}
                    onDecision={(action, reason) =>
                      commissionDecision.mutate({ commissionId: item.id, action, reason })
                    }
                    onPay={() => {
                      setSelectedCommission(item)
                      setDialog('pay')
                      setPaymentReference('')
                      setNote('')
                      payMutation.reset()
                    }}
                    busy={commissionDecision.isPending || payMutation.isPending}
                  />
                ))}
              </div>
            )}
          </Card>
        </div>
      )}
      <Dialog
        open={dialog === 'referral'}
        onOpenChange={(open) => {
          if (!referralMutation.isPending) setDialog(open ? 'referral' : null)
        }}
        title="Record Realtor referral"
        description="Record a referred contact and keep it linked to the partner and branch."
        size="md"
        fitContent
        compactOnMobile
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setDialog(null)}>
              Cancel
            </Button>
            <Button
              isLoading={referralMutation.isPending}
              disabled={!selectedPartner || !branchId || !name.trim() || !phone.trim()}
              onClick={() => referralMutation.mutate()}
            >
              Record referral
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          {referralMutation.isError ? (
            <Alert tone="danger" role="alert">
              {actionErrorMessage(referralMutation.error, 'The referral could not be recorded.')}
            </Alert>
          ) : null}
          <FormSection className="space-y-4">
            <PartnerSelector
              partners={partners}
              value={selectedPartner}
              onChange={setSelectedPartner}
            />
            <FormControl id="referral-name" label="Contact name" required>
              <TextInput value={name} onChange={(event) => setName(event.target.value)} />
            </FormControl>
            <div className="tablet:grid-cols-2 grid grid-cols-1 gap-3">
              <FormControl id="referral-phone" label="Phone" required>
                <TextInput value={phone} onChange={(event) => setPhone(event.target.value)} />
              </FormControl>
              <FormControl id="referral-email" label="Email">
                <TextInput
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                />
              </FormControl>
            </div>
            <FormControl id="referral-branch" label="Owning branch" required>
              <DropdownSelect
                value={branchId}
                onChange={setBranchId}
                options={[
                  { value: '', label: 'Choose a branch' },
                  ...(choicesQuery.data?.branches ?? []).map((item) => ({
                    value: String(item.id),
                    label: item.name,
                  })),
                ]}
              />
            </FormControl>
          </FormSection>
        </div>
      </Dialog>
      <Dialog
        open={dialog === 'commission'}
        onOpenChange={(open) => {
          if (!commissionMutation.isPending) setDialog(open ? 'commission' : null)
        }}
        title="Record partner commission"
        description="Create a pending record from the agreed commission basis; approval and payment are recorded separately."
        size="md"
        fitContent
        compactOnMobile
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setDialog(null)}>
              Cancel
            </Button>
            <Button
              isLoading={commissionMutation.isPending}
              disabled={!selectedPartner || amount === ''}
              onClick={() => commissionMutation.mutate()}
            >
              Record commission
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          {commissionMutation.isError ? (
            <Alert tone="danger" role="alert">
              {actionErrorMessage(
                commissionMutation.error,
                'The commission could not be recorded.',
              )}
            </Alert>
          ) : null}
          <FormSection className="space-y-4">
            <PartnerSelector
              partners={partners}
              value={selectedPartner}
              onChange={setSelectedPartner}
            />
            <div className="tablet:grid-cols-2 grid grid-cols-1 gap-3">
              <FormControl id="commission-basis" label="Commission basis (NGN)" required>
                <TextInput
                  type="number"
                  min="0"
                  step="0.01"
                  value={amount}
                  onChange={(event) => setAmount(event.target.value)}
                />
              </FormControl>
              <FormControl id="commission-rate" label="Rate (%)">
                <TextInput
                  type="number"
                  min="0"
                  max="100"
                  step="0.01"
                  value={rate}
                  onChange={(event) => setRate(event.target.value)}
                />
              </FormControl>
            </div>
            <FormControl id="commission-note" label="Note">
              <TextArea rows={3} value={note} onChange={(event) => setNote(event.target.value)} />
            </FormControl>
            <Alert tone="info">
              This creates a pending verification record. It does not automatically pay the partner.
            </Alert>
          </FormSection>
        </div>
      </Dialog>
      <Dialog
        open={dialog === 'pay'}
        onOpenChange={(open) => {
          if (!payMutation.isPending) setDialog(open ? 'pay' : null)
        }}
        title="Record commission payment"
        description={
          selectedCommission
            ? `${selectedCommission.partner_name} · ${money(selectedCommission.commission_due)}`
            : 'Confirm the payment reference.'
        }
        size="sm"
        fitContent
        compactOnMobile
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setDialog(null)}>
              Cancel
            </Button>
            <Button
              isLoading={payMutation.isPending}
              disabled={!paymentReference.trim()}
              onClick={() => payMutation.mutate()}
            >
              Mark paid
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          {payMutation.isError ? (
            <Alert tone="danger" role="alert">
              {actionErrorMessage(payMutation.error, 'The payment could not be recorded.')}
            </Alert>
          ) : null}
          <FormSection className="space-y-4">
            <FormControl id="commission-reference" label="Payment reference" required>
              <TextInput
                value={paymentReference}
                onChange={(event) => setPaymentReference(event.target.value)}
                maxLength={120}
              />
            </FormControl>
            <FormControl id="commission-payment-note" label="Note">
              <TextArea rows={3} value={note} onChange={(event) => setNote(event.target.value)} />
            </FormControl>
          </FormSection>
        </div>
      </Dialog>
    </PageLayout>
  )
}

function ReferralRow({ item }: { item: PartnerReferral }) {
  return (
    <article className="border-border-subtle bg-surface hover:border-primary/25 desktop:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] shadow-elevation-sm hover:shadow-elevation-md grid min-w-0 gap-4 rounded-2xl border p-4 transition-[border-color,box-shadow] sm:p-5">
      <div className="flex min-w-0 items-start gap-3">
        <span className="bg-primary-subtle text-primary flex size-10 shrink-0 items-center justify-center rounded-xl">
          <Handshake className="size-5" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-text-primary text-label min-w-0 font-semibold break-words">
              {item.full_name}
            </h3>
            <StatusChip dense label={item.status_display} tone={tone(item.status)} />
          </div>
          <p className="text-caption text-text-secondary mt-1 break-all">{item.phone}</p>
          {item.email ? (
            <p className="text-caption text-text-secondary mt-1 break-all">{item.email}</p>
          ) : null}
        </div>
      </div>
      <dl className="text-caption rounded-control bg-surface-muted grid min-w-0 grid-cols-2 gap-x-4 gap-y-3 p-3">
        <div className="min-w-0">
          <dt className="text-text-secondary">Referred by</dt>
          <dd className="text-text-primary mt-0.5 font-semibold break-words">
            {item.partner_name}
          </dd>
        </div>
        <div className="min-w-0">
          <dt className="text-text-secondary">Branch</dt>
          <dd className="text-text-primary mt-0.5 font-semibold break-words">
            {item.branch_name || 'No branch'}
          </dd>
        </div>
        <div className="min-w-0">
          <dt className="text-text-secondary">Date referred</dt>
          <dd className="text-text-primary mt-0.5 font-semibold">{dateLabel(item.created_at)}</dd>
        </div>
        <div className="min-w-0">
          <dt className="text-text-secondary">Estimated value</dt>
          <dd className="text-text-primary mt-0.5 font-semibold break-words">
            {money(item.estimated_value)}
          </dd>
        </div>
      </dl>
    </article>
  )
}

function CommissionRow({
  item,
  canUpdate,
  onDecision,
  onPay,
  busy,
}: {
  item: PartnerCommission
  canUpdate: boolean
  onDecision: (action: 'approve' | 'reject', note: string) => void
  onPay: () => void
  busy: boolean
}) {
  const [reason, setReason] = useState('')
  return (
    <article className="grid min-w-0 gap-4 p-4 sm:p-5">
      <div className="flex min-w-0 items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-text-primary text-label font-semibold break-words">
            {item.partner_name}
          </h3>
          <p className="text-caption text-text-secondary mt-1 break-all">
            {item.partner_email}
            {item.lead_name ? ` · ${item.lead_name}` : ''}
          </p>
          <p className="text-caption text-text-secondary mt-1 break-words">
            Created {dateLabel(item.created_at)}
            {item.payment_reference ? ` · Reference ${item.payment_reference}` : ''}
          </p>
        </div>
        <StatusChip
          className="shrink-0"
          dense
          label={item.status.replaceAll('_', ' ')}
          tone={tone(item.status)}
        />
      </div>
      <dl className="text-caption rounded-control bg-surface-muted grid min-w-0 grid-cols-1 gap-x-4 gap-y-3 p-3 min-[480px]:grid-cols-2">
        <div>
          <dt className="text-text-secondary">Basis</dt>
          <dd className="text-text-primary mt-0.5 font-semibold break-words">
            {money(item.amount_basis)}
          </dd>
        </div>
        <div>
          <dt className="text-text-secondary">Commission</dt>
          <dd className="text-text-primary mt-0.5 font-semibold break-words">
            {money(item.commission_due)} · {item.commission_rate}%
          </dd>
        </div>
      </dl>
      {canUpdate && item.status === 'pending_verification' ? (
        <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:items-end sm:justify-end">
          <TextInput
            className="min-h-9 w-full sm:max-w-64"
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            aria-label={`Decision note for commission ${item.id}`}
            placeholder="Decision note"
          />
          <div className="flex flex-wrap justify-end gap-2">
            <Button size="sm" disabled={busy} onClick={() => onDecision('approve', reason)}>
              Approve
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={busy || !reason.trim()}
              onClick={() => onDecision('reject', reason)}
            >
              Reject
            </Button>
          </div>
        </div>
      ) : canUpdate && item.status === 'approved' ? (
        <div className="flex justify-end">
          <Button size="sm" disabled={busy} onClick={onPay}>
            Record payment
          </Button>
        </div>
      ) : null}
    </article>
  )
}

export function MarketingPartnerWorkPortalPage() {
  const routeSearch = useSearch({
    from: '/_protected/marketing/partner-portal',
  }) as MarketingPartnerPortalSearch
  const navigate = useNavigate({ from: '/marketing/partner-portal' })
  const access = useMarketingAccess()
  const client = useQueryClient()
  const { showToast } = useToast()
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const [createOpen, setCreateOpen] = useState(false)
  const [selectedPartner, setSelectedPartner] = useState('')
  const [title, setTitle] = useState('')
  const [objective, setObjective] = useState('')
  const [dueDate, setDueDate] = useState('')
  const [fee, setFee] = useState('0')
  const [proof, setProof] = useState('')
  const [requiresReach, setRequiresReach] = useState(false)
  const [requiresLeads, setRequiresLeads] = useState(false)
  const [reviewingReport, setReviewingReport] = useState<PartnerTaskReport | null>(null)
  const [decision, setDecision] = useState<'approved' | 'rejected'>('approved')
  const [reviewNote, setReviewNote] = useState('')
  const [formError, setFormError] = useState('')
  const filters = cleanFilters({
    search: search.trim(),
    status: status || undefined,
    limit: 100,
    offset: 0,
  })
  const filterKey = JSON.stringify(filters)
  const taskQuery = useQuery({
    queryKey: partnerPlacementQueryKeys.tasks(access.scope, filterKey),
    queryFn: ({ signal }) => partnerPlacementApi.tasks(filters, signal),
    enabled: access.canList,
    staleTime: 60_000,
  })
  const tasks = taskQuery.data?.items ?? []
  const pendingReports = tasks.flatMap((task) =>
    task.reports.filter((report) => report.status === 'submitted'),
  )
  const linkedTask = routeSearch.taskId
    ? tasks.find((task) => task.id === routeSearch.taskId)
    : undefined
  const linkedReport = routeSearch.reportId
    ? routeSearch.taskId
      ? linkedTask?.reports.find((report) => report.id === routeSearch.reportId)
      : tasks.flatMap((task) => task.reports).find((report) => report.id === routeSearch.reportId)
    : undefined
  const notificationReview =
    access.canUpdate && linkedReport?.status === 'submitted' ? linkedReport : null
  const activeReviewingReport = reviewingReport ?? notificationReview
  const reportTargetNotice =
    routeSearch.reportId && taskQuery.isSuccess
      ? !access.canUpdate
        ? 'Your access allows you to view this portal but not review reports.'
        : !linkedReport || linkedReport.status !== 'submitted'
          ? 'This report is no longer awaiting review or is not available in your access scope.'
          : ''
      : ''
  const portfolioQuery = useQuery({
    queryKey: partnerPlacementQueryKeys.portfolio(access.scope, ''),
    queryFn: ({ signal }) => partnerPlacementApi.portfolio({ limit: 100, offset: 0 }, signal),
    enabled: access.canCreate,
    staleTime: 60_000,
  })
  const eligiblePartners = (portfolioQuery.data?.items ?? []).filter(
    (item) =>
      item.status === 'active' &&
      (item.partner_role === 'realtor' ||
        ['surveyor', 'lawyer', 'consultant'].includes(item.partner_role)),
  )
  const taskMutation = useMutation({
    mutationFn: () => {
      const partner = eligiblePartners.find((item) => String(item.id) === selectedPartner)
      if (!partner) throw new Error('Choose an eligible active partner.')
      return partnerPlacementApi.createTask({
        partner_id: partner.id,
        partner_type: partner.partner_role === 'realtor' ? 'realtor' : 'external_partner',
        title: title.trim(),
        objective: objective.trim(),
        due_date: dueDate || null,
        fee: Number(fee),
        proof_requirement: proof.trim(),
        requires_reach: requiresReach,
        requires_lead_count: requiresLeads,
      })
    },
    onSuccess: async () => {
      setCreateOpen(false)
      setTitle('')
      setObjective('')
      setDueDate('')
      setFee('0')
      setProof('')
      setRequiresReach(false)
      setRequiresLeads(false)
      await client.invalidateQueries({ queryKey: partnerPlacementQueryKeys.root })
      showToast({
        title: 'Task assigned',
        description: 'The partner has been notified and can view it in their workspace.',
        tone: 'success',
      })
    },
  })
  const reviewMutation = useMutation({
    mutationFn: () =>
      partnerPlacementApi.reviewReport(activeReviewingReport!.id, {
        status: decision,
        review_note: reviewNote.trim(),
      }),
    onSuccess: async () => {
      setReviewingReport(null)
      setReviewNote('')
      setDecision('approved')
      if (routeSearch.reportId) {
        void navigate({
          search: (previous: MarketingPartnerPortalSearch) => ({
            ...previous,
            reportId: undefined,
          }),
        })
      }
      await client.invalidateQueries({ queryKey: partnerPlacementQueryKeys.root })
      showToast({
        title: decision === 'approved' ? 'Report approved' : 'Changes requested',
        description:
          decision === 'approved'
            ? 'The task has been completed.'
            : 'The partner can submit a new report attempt.',
        tone: 'success',
      })
    },
  })
  const mutationError = taskMutation.error || reviewMutation.error
  function closeReviewDialog() {
    if (reviewMutation.isPending) return
    setReviewingReport(null)
    setReviewNote('')
    setDecision('approved')
    reviewMutation.reset()
    if (routeSearch.reportId) {
      void navigate({
        search: (previous: MarketingPartnerPortalSearch) => ({ ...previous, reportId: undefined }),
      })
    }
  }

  return (
    <PageLayout
      title="Partner work portal"
      subtitle="Assign Marketing tasks, review partner reports, and preserve each task’s lifecycle history."
      leading={
        <span className="bg-nav-area-marketing-soft text-nav-area-marketing rounded-control flex size-10 items-center justify-center">
          <Megaphone className="size-5" aria-hidden="true" />
        </span>
      }
      actionsInline
      actions={
        access.canCreate ? (
          <Button
            size="sm"
            aria-label="Assign partner task"
            className="max-[480px]:text-caption max-[480px]:min-h-9 max-[480px]:px-3 max-[361px]:size-9 max-[361px]:px-0"
            onClick={() => {
              setCreateOpen(true)
              setFormError('')
              taskMutation.reset()
            }}
            leadingIcon={<Plus className="size-4" aria-hidden="true" />}
          >
            <ResponsivePageActionLabel full="Assign task" compact="Assign" />
          </Button>
        ) : undefined
      }
    >
      {!access.canList ? (
        <PageAccessError loading={access.loading} />
      ) : (
        <div className="space-y-5">
          {reportTargetNotice ? (
            <Alert tone="warning" role="status" title="Report link needs attention">
              {reportTargetNotice}
            </Alert>
          ) : null}
          {mutationError ? (
            <Alert tone="danger" role="alert">
              {mutationError.message}
            </Alert>
          ) : null}
          <div className="tablet:grid-cols-2 desktop:grid-cols-4 grid grid-cols-2 gap-3">
            <Stat
              label="Tasks in scope"
              value={taskQuery.isPending ? '—' : String(taskQuery.data?.count ?? tasks.length)}
              icon={Megaphone}
            />
            <Stat
              label="Awaiting report review"
              value={taskQuery.isPending ? '—' : String(pendingReports.length)}
              icon={FileUp}
            />
            <Stat
              label="In progress"
              value={
                taskQuery.isPending
                  ? '—'
                  : String(tasks.filter((task) => task.status === 'in_progress').length)
              }
              icon={CalendarDays}
            />
            <Stat
              label="Completed"
              value={
                taskQuery.isPending
                  ? '—'
                  : String(tasks.filter((task) => task.status === 'approved').length)
              }
              icon={Check}
            />
          </div>
          <Card className="tablet:grid-cols-2 grid grid-cols-1 gap-3 p-4" elevation="sm">
            <FormControl id="partner-task-search" label="Search tasks">
              <TextInput
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Task or partner name"
              />
            </FormControl>
            <FormControl id="partner-task-status" label="Status">
              <DropdownSelect
                value={status}
                onChange={setStatus}
                options={[
                  { value: '', label: 'All statuses' },
                  ...['assigned', 'in_progress', 'report_submitted', 'approved', 'cancelled'].map(
                    (value) => ({ value, label: value.replaceAll('_', ' ') }),
                  ),
                ]}
              />
            </FormControl>
          </Card>
          {taskQuery.isPending ? (
            <div className="space-y-3">
              {Array.from({ length: 3 }, (_, index) => (
                <Skeleton key={index} className="h-32" />
              ))}
            </div>
          ) : taskQuery.isError ? (
            <ErrorState
              title="Partner tasks could not load"
              error={taskQuery.error}
              action={
                <Button variant="outline" onClick={() => void taskQuery.refetch()}>
                  Try again
                </Button>
              }
            />
          ) : tasks.length === 0 ? (
            <Card>
              <EmptyState
                title="No partner tasks yet"
                description="Assign eligible Realtors or mapped professional partners a task with clear objectives and reporting requirements."
                action={
                  access.canCreate ? (
                    <Button onClick={() => setCreateOpen(true)}>Assign task</Button>
                  ) : undefined
                }
              />
            </Card>
          ) : (
            <div className="space-y-3">
              <Card className="flex flex-wrap items-center justify-between gap-2" elevation="sm">
                <div>
                  <h2 className="text-label text-text-primary font-semibold">
                    Assignments and reports
                  </h2>
                  <p className="text-caption text-text-secondary mt-1">
                    Each assignment keeps its reports and review history together.
                  </p>
                </div>
                <StatusChip label={`${tasks.length} tasks`} tone="info" />
              </Card>
              <div className="space-y-3">
                {tasks.map((task) => (
                  <TaskStaffRow
                    key={task.id}
                    task={task}
                    canUpdate={access.canUpdate}
                    onReview={(report) => {
                      setReviewingReport(report)
                      setDecision('approved')
                      setReviewNote('')
                      reviewMutation.reset()
                    }}
                    onCancel={() =>
                      partnerPlacementApi
                        .updateTask(task.id, { status: 'cancelled' })
                        .then(() =>
                          client.invalidateQueries({ queryKey: partnerPlacementQueryKeys.root }),
                        )
                    }
                  />
                ))}
              </div>
            </div>
          )}
        </div>
      )}
      <Dialog
        open={createOpen}
        onOpenChange={(open) => {
          if (!taskMutation.isPending) setCreateOpen(open)
        }}
        title="Assign partner task"
        description="Set a clear outcome, due date, fee, and only the metrics needed to review the work."
        size="lg"
        fitContent
        compactOnMobile
        dismissDisabled={taskMutation.isPending}
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button
              leadingIcon={<Send className="size-4" aria-hidden="true" />}
              isLoading={taskMutation.isPending}
              disabled={!selectedPartner || !title.trim()}
              onClick={() => taskMutation.mutate()}
            >
              Assign task
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          {formError || taskMutation.isError ? (
            <Alert tone="danger" role="alert">
              {formError ||
                (taskMutation.error
                  ? actionErrorMessage(taskMutation.error, 'The task could not be assigned.')
                  : 'The task could not be assigned.')}
            </Alert>
          ) : null}
          <FormSection className="space-y-4">
            <PartnerSelector
              partners={eligiblePartners}
              value={selectedPartner}
              onChange={setSelectedPartner}
            />
            <FormControl id="partner-task-title" label="Task title" required>
              <TextInput
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                maxLength={180}
              />
            </FormControl>
            <FormControl id="partner-task-objective" label="Objective">
              <TextArea
                rows={3}
                value={objective}
                onChange={(event) => setObjective(event.target.value)}
              />
            </FormControl>
            <div className="tablet:grid-cols-2 grid grid-cols-1 gap-3">
              <FormControl id="partner-task-due" label="Due date">
                <DatePickerField
                  id="partner-task-due"
                  value={dueDate}
                  onValueChange={setDueDate}
                  clearable
                  placeholder="Choose due date"
                />
              </FormControl>
              <FormControl id="partner-task-fee" label="Fee (NGN)">
                <TextInput
                  type="number"
                  min="0"
                  step="0.01"
                  value={fee}
                  onChange={(event) => setFee(event.target.value)}
                />
              </FormControl>
            </div>
            <FormControl id="partner-task-proof" label="Evidence requested">
              <TextArea
                rows={2}
                value={proof}
                onChange={(event) => setProof(event.target.value)}
                placeholder="Describe any documents, images, or other proof required."
              />
            </FormControl>
            <fieldset className="rounded-control bg-surface-muted space-y-2 p-3">
              <legend className="text-label text-text-primary px-1 font-semibold">
                Report metrics
              </legend>
              <label className="text-body-sm flex min-h-10 items-center gap-2">
                <input
                  type="checkbox"
                  checked={requiresReach}
                  onChange={(event) => setRequiresReach(event.target.checked)}
                />
                Require reach
              </label>
              <label className="text-body-sm flex min-h-10 items-center gap-2">
                <input
                  type="checkbox"
                  checked={requiresLeads}
                  onChange={(event) => setRequiresLeads(event.target.checked)}
                />
                Require lead count
              </label>
            </fieldset>
          </FormSection>
        </div>
      </Dialog>
      <Dialog
        open={Boolean(activeReviewingReport)}
        onOpenChange={(open) => {
          if (!open) closeReviewDialog()
        }}
        title="Review partner report"
        description={
          activeReviewingReport
            ? `${activeReviewingReport.partner_name} · ${activeReviewingReport.task_title}`
            : 'Review the report and its supporting evidence.'
        }
        size="md"
        fitContent
        compactOnMobile
        dismissDisabled={reviewMutation.isPending}
        footer={
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="outline" onClick={closeReviewDialog}>
              Cancel
            </Button>
            <Button
              variant={decision === 'rejected' ? 'danger' : 'primary'}
              isLoading={reviewMutation.isPending}
              disabled={decision === 'rejected' && !reviewNote.trim()}
              onClick={() => reviewMutation.mutate()}
            >
              {decision === 'approved' ? 'Approve report' : 'Request changes'}
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          {reviewMutation.isError ? (
            <Alert tone="danger" role="alert">
              {actionErrorMessage(reviewMutation.error, 'The report decision could not be saved.')}
            </Alert>
          ) : null}
          <FormSection className="space-y-4">
            {activeReviewingReport ? (
              <>
                <p className="text-body-sm text-text-secondary break-words whitespace-pre-wrap">
                  {activeReviewingReport.note || 'No written report was included.'}
                </p>
                <dl className="grid grid-cols-2 gap-3">
                  {activeReviewingReport.requires_reach ? (
                    <div className="rounded-control bg-surface-muted p-3">
                      <dt className="text-caption text-text-secondary">Reach</dt>
                      <dd className="text-text-primary mt-1 font-semibold">
                        {activeReviewingReport.reach.toLocaleString()}
                      </dd>
                    </div>
                  ) : null}
                  {activeReviewingReport.requires_lead_count ? (
                    <div className="rounded-control bg-surface-muted p-3">
                      <dt className="text-caption text-text-secondary">Leads</dt>
                      <dd className="text-text-primary mt-1 font-semibold">
                        {activeReviewingReport.lead_count.toLocaleString()}
                      </dd>
                    </div>
                  ) : null}
                </dl>
                {activeReviewingReport.evidence.length ? (
                  <div className="space-y-2">
                    <h3 className="text-label font-semibold">Private evidence</h3>
                    {activeReviewingReport.evidence.map((file) => (
                      <a
                        key={file.id}
                        href={file.download_url}
                        target="_blank"
                        rel="noreferrer"
                        className="border-border-subtle text-caption rounded-control flex min-h-10 items-center justify-between gap-2 border px-3"
                      >
                        <span className="break-all">{file.original_filename}</span>
                        <ArrowDownToLine className="size-4 shrink-0" aria-hidden="true" />
                      </a>
                    ))}
                  </div>
                ) : (
                  <p className="text-caption text-text-secondary">No evidence was attached.</p>
                )}
              </>
            ) : null}
            <FormControl id="partner-report-decision" label="Decision">
              <DropdownSelect
                value={decision}
                onChange={(value) => setDecision(value as 'approved' | 'rejected')}
                options={[
                  { value: 'approved', label: 'Approve and complete task' },
                  { value: 'rejected', label: 'Request a new report attempt' },
                ]}
              />
            </FormControl>
            {decision === 'rejected' ? (
              <FormControl id="partner-report-review-note" label="Feedback" required>
                <TextArea
                  rows={3}
                  value={reviewNote}
                  onChange={(event) => setReviewNote(event.target.value)}
                  placeholder="Explain what should be corrected."
                />
              </FormControl>
            ) : null}
          </FormSection>
        </div>
      </Dialog>
    </PageLayout>
  )
}

function TaskStaffRow({
  task,
  canUpdate,
  onReview,
  onCancel,
}: {
  task: PartnerWorkTask
  canUpdate: boolean
  onReview: (report: PartnerTaskReport) => void
  onCancel: () => Promise<unknown>
}) {
  const latestReport = task.reports.at(-1)
  const [cancelError, setCancelError] = useState('')
  const [isCancelling, setIsCancelling] = useState(false)
  const [confirmCancel, setConfirmCancel] = useState(false)
  const { showToast } = useToast()

  const cancelTask = async () => {
    setCancelError('')
    setIsCancelling(true)
    try {
      await onCancel()
      setConfirmCancel(false)
      showToast({
        title: 'Task cancelled',
        description: `${task.title} is no longer active for this partner.`,
        tone: 'success',
      })
    } catch (error) {
      setCancelError(actionErrorMessage(error, 'Task could not be cancelled.'))
    } finally {
      setIsCancelling(false)
    }
  }

  return (
    <article className="border-border-subtle bg-surface hover:border-primary/25 shadow-elevation-sm hover:shadow-elevation-md min-w-0 space-y-4 rounded-2xl border p-4 transition-[border-color,box-shadow] sm:p-5">
      <header className="desktop:flex-row desktop:items-start desktop:justify-between flex min-w-0 flex-col gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <span className="bg-nav-area-marketing-soft text-nav-area-marketing rounded-control flex size-10 shrink-0 items-center justify-center">
            <Megaphone className="size-5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-text-primary text-label min-w-0 font-semibold break-words">
                {task.title}
              </h3>
              <StatusChip dense label={task.status.replaceAll('_', ' ')} tone={tone(task.status)} />
            </div>
            <p className="text-caption text-text-secondary mt-1 break-words">{task.partner_name}</p>
            <p className="text-caption text-text-muted mt-0.5 break-all">{task.partner_email}</p>
          </div>
        </div>
        {canUpdate && ['assigned', 'in_progress'].includes(task.status) ? (
          <Button
            size="sm"
            variant="outline"
            className="desktop:w-auto w-full shrink-0"
            onClick={() => {
              setCancelError('')
              setConfirmCancel(true)
            }}
          >
            Cancel task
          </Button>
        ) : null}
      </header>

      <p className="text-body-sm text-text-secondary rounded-control bg-surface-muted p-3 break-words">
        {task.objective || 'No objective description was provided.'}
      </p>

      <dl className="text-caption rounded-control bg-surface-muted desktop:grid-cols-4 grid min-w-0 grid-cols-2 gap-x-4 gap-y-3 p-3">
        <div>
          <dt className="text-text-secondary">Due date</dt>
          <dd className="text-text-primary mt-0.5 font-semibold">{dateLabel(task.due_date)}</dd>
        </div>
        <div>
          <dt className="text-text-secondary">Task fee</dt>
          <dd className="text-text-primary mt-0.5 font-semibold break-words">{money(task.fee)}</dd>
        </div>
        <div>
          <dt className="text-text-secondary">Report attempts</dt>
          <dd className="text-text-primary mt-0.5 font-semibold">{task.report_count}</dd>
        </div>
        <div>
          <dt className="text-text-secondary">Required metrics</dt>
          <dd className="text-text-primary mt-0.5 font-semibold break-words">
            {[task.requires_reach ? 'Reach' : '', task.requires_lead_count ? 'Leads' : '']
              .filter(Boolean)
              .join(' · ') || 'None'}
          </dd>
        </div>
      </dl>

      {latestReport ? (
        <section className="border-border-subtle bg-surface-muted rounded-control min-w-0 space-y-2 border p-3 sm:p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="text-caption text-text-primary font-semibold">Latest report</h4>
              <p className="text-caption text-text-secondary mt-0.5">
                Received {dateLabel(latestReport.created_at)} · {latestReport.evidence.length}{' '}
                attachment
                {latestReport.evidence.length === 1 ? '' : 's'}
              </p>
            </div>
            <StatusChip
              dense
              label={reportTone(latestReport.status).label}
              tone={reportTone(latestReport.status).tone}
            />
          </div>
          {latestReport.review_note ? (
            <p className="text-caption text-text-secondary break-words">
              <span className="text-text-primary font-semibold">Review feedback:</span>{' '}
              {latestReport.review_note}
            </p>
          ) : null}
          {latestReport.status === 'submitted' && canUpdate ? (
            <div className="flex justify-start pt-1">
              <Button size="sm" onClick={() => onReview(latestReport)}>
                Review report
              </Button>
            </div>
          ) : null}
        </section>
      ) : null}

      <details className="border-border-subtle border-t pt-3">
        <summary className="text-caption text-text-primary hover:bg-surface-muted focus-visible:shadow-focus-ring rounded-control inline-flex min-h-10 cursor-pointer items-center gap-2 px-2 font-semibold">
          Activity history
          <span className="text-text-secondary font-normal">
            {task.history.length} {task.history.length === 1 ? 'event' : 'events'}
          </span>
        </summary>
        {task.history.length ? (
          <ol className="mt-3 grid min-w-0 gap-2">
            {task.history.map((event) => {
              const timestamp = dateTimeLabel(event.created_at)
              return (
                <li
                  key={event.id}
                  className="rounded-control bg-surface-muted flex min-w-0 flex-col gap-1.5 p-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4"
                >
                  <div className="flex min-w-0 items-start gap-2.5">
                    <span
                      className="bg-primary mt-1.5 size-2 shrink-0 rounded-full"
                      aria-hidden="true"
                    />
                    <div className="min-w-0">
                      <p className="text-caption text-text-primary font-semibold break-words capitalize">
                        {event.event_type.replaceAll('_', ' ')}
                      </p>
                      <p className="text-caption text-text-secondary mt-0.5 break-words">
                        {event.actor_name || 'System'}
                      </p>
                    </div>
                  </div>
                  <time
                    className="text-caption text-text-secondary pl-4 sm:shrink-0 sm:pl-0"
                    dateTime={event.created_at}
                  >
                    {timestamp}
                  </time>
                </li>
              )
            })}
          </ol>
        ) : (
          <p className="text-caption text-text-secondary rounded-control bg-surface-muted mt-2 p-3">
            No activity has been recorded for this task yet.
          </p>
        )}
      </details>

      <Dialog
        open={confirmCancel}
        onOpenChange={(open) => {
          if (!isCancelling) setConfirmCancel(open)
        }}
        title="Cancel this partner task?"
        description="The task will stop being available to the partner. Its messages and activity history will remain recorded."
        size="sm"
        fitContent
        compactOnMobile
        dismissDisabled={isCancelling}
        footer={
          <div className="flex flex-wrap justify-end gap-2">
            <Button
              variant="outline"
              onClick={() => setConfirmCancel(false)}
              disabled={isCancelling}
            >
              Keep task
            </Button>
            <Button variant="danger" onClick={() => void cancelTask()} isLoading={isCancelling}>
              Cancel task
            </Button>
          </div>
        }
      >
        {cancelError ? (
          <Alert tone="danger" role="alert">
            {cancelError}
          </Alert>
        ) : null}
        <p className="text-body-sm text-text-secondary">
          This change is recorded in the task activity history and cannot be undone from this page.
        </p>
      </Dialog>
    </article>
  )
}
