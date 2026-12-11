import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { useForm } from '@tanstack/react-form'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate, useSearch } from '@tanstack/react-router'
import {
  AlertCircle,
  ArrowUpRight,
  Building2,
  CalendarClock,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Headset,
  Mail,
  Phone,
  Plus,
  Search,
  UserRound,
  UserRoundCog,
} from 'lucide-react'

import { authSessionQueryOptions, hasPermission } from '@/shared/auth/session'
import { presentError } from '@/shared/errors'
import { useToast } from '@/shared/feedback/use-toast'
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
import { StatusChip, type StatusTone } from '@/shared/ui/status-chip'
import { TimePickerField } from '@/shared/ui/time-picker-field'
import { type MarketingSupportSearch, supportPeriodRange } from '../features/support/support.search'
import {
  marketingSupportApi,
  SUPPORT_PERIODS,
  SUPPORT_PRIORITIES,
  SUPPORT_SOURCES,
  SUPPORT_STATUSES,
  SUPPORT_TYPES,
  type SupportFollowUpCreateInput,
  type SupportInquiryCreateInput,
  type SupportInquiryDto,
  type SupportInquiryStatus,
  type SupportRoutingChoiceDto,
} from '../features/support/support.api'
import {
  marketingSupportQueryKeys,
  marketingSupportQueries,
} from '../features/support/support.queries'

const PAGE_SIZE = 25

type InquiryDraft = {
  lead_name: string
  phone: string
  email: string
  notes: string
  source: string
  inquiry_type: string
  priority: string
  branch_id: string
  assigned_agent_id: string
}

const initialInquiryDraft: InquiryDraft = {
  lead_name: '',
  phone: '',
  email: '',
  notes: '',
  source: 'website',
  inquiry_type: 'support',
  priority: 'medium',
  branch_id: '',
  assigned_agent_id: '',
}

type FollowUpDraft = { action: string; date: string; time: string; notes: string }

const initialFollowUpDraft: FollowUpDraft = { action: '', date: '', time: '09:00', notes: '' }

const STATUS_TONES: Record<SupportInquiryStatus, StatusTone> = {
  new: 'primary',
  contacted: 'info',
  in_progress: 'warning',
  escalated: 'danger',
  resolved: 'success',
}

function labelFor(value: string, options: readonly { value: string; label: string }[]) {
  return options.find((option) => option.value === value)?.label ?? value.replaceAll('_', ' ')
}

function formatDate(value: string | null | undefined, withTime = false) {
  if (!value) return 'Not recorded'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return 'Not recorded'
  return new Intl.DateTimeFormat('en-NG', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    ...(withTime ? { hour: 'numeric', minute: '2-digit' } : {}),
  }).format(date)
}

function localDateTime(date: string, time: string) {
  const parsed = new Date(`${date}T${time}:00`)
  return Number.isNaN(parsed.getTime()) ? null : parsed
}

function initialFollowUpFields() {
  return { ...initialFollowUpDraft }
}

function MetricCard({
  icon,
  label,
  value,
  detail,
}: {
  icon: React.ReactNode
  label: string
  value: string | number
  detail?: string
}) {
  return (
    <Card className="phone:p-4 flex min-w-0 items-start gap-2.5 p-3">
      <span className="bg-primary-subtle text-primary rounded-control phone:size-10 flex size-9 shrink-0 items-center justify-center">
        {icon}
      </span>
      <div className="min-w-0">
        <p className="text-caption text-text-secondary leading-snug">{label}</p>
        <p className="text-h2 text-text-primary mt-1 font-semibold tabular-nums">{value}</p>
        {detail ? <p className="text-caption text-text-muted mt-1 line-clamp-2">{detail}</p> : null}
      </div>
    </Card>
  )
}

function agentOptions(agents: SupportRoutingChoiceDto[], branchId: string) {
  const selectedBranch = branchId ? Number(branchId) : null
  return agents
    .filter((agent) => !selectedBranch || agent.branch_id === selectedBranch)
    .map((agent) => ({ value: String(agent.id), label: agent.name }))
}

export function MarketingSupportPage() {
  const search = useSearch({ from: '/_protected/marketing/support' }) as MarketingSupportSearch
  const navigate = useNavigate()
  const sessionQuery = useQuery(authSessionQueryOptions())
  const session = sessionQuery.data
  const userId = session?.user.id ?? 0
  const employeeId = session?.employee.employee_id ?? ''
  const canView = Boolean(session && hasPermission(session.permissions, 'leads', 'view'))
  const canCreate = Boolean(session && hasPermission(session.permissions, 'leads', 'create'))
  const canUpdate = Boolean(session && hasPermission(session.permissions, 'leads', 'update'))
  const queryClient = useQueryClient()
  const toast = useToast()
  const [searchDraftState, setSearchDraftState] = useState({
    routeQuery: search.q,
    value: search.q,
  })
  const [createOpen, setCreateOpen] = useState(false)
  const [createStep, setCreateStep] = useState(0)
  const [createError, setCreateError] = useState('')
  const [createValidation, setCreateValidation] = useState<Record<string, string>>({})
  const [selectedInquiryId, setSelectedInquiryId] = useState<number | null>(null)
  const [followUpOpen, setFollowUpOpen] = useState(false)
  const [followUpError, setFollowUpError] = useState('')
  const [followUpValidation, setFollowUpValidation] = useState<Record<string, string>>({})
  const [statusDraft, setStatusDraft] = useState<SupportInquiryStatus | ''>('')
  const [assigneeDraft, setAssigneeDraft] = useState('')
  const searchDraft = searchDraftState.routeQuery === search.q ? searchDraftState.value : search.q
  const range = useMemo(() => supportPeriodRange(search.period), [search.period])
  const listParams = {
    search: search.q,
    status: search.status === 'all' ? '' : search.status,
    source: search.source === 'all' ? '' : search.source,
    priority: search.priority === 'all' ? '' : search.priority,
    inquiryType: search.inquiryType === 'all' ? '' : search.inquiryType,
    branchId: search.branchId,
    dateFrom: range.dateFrom,
    dateTo: range.dateTo,
    limit: PAGE_SIZE,
    offset: (search.page - 1) * PAGE_SIZE,
  }
  const listQuery = useQuery({
    ...marketingSupportQueries.list(userId, employeeId, listParams),
    enabled: canView,
  })
  const routingQuery = useQuery({
    ...marketingSupportQueries.routingOptions(userId, employeeId),
    enabled: canView,
  })
  const detailQuery = useQuery({
    ...marketingSupportQueries.detail(userId, employeeId, selectedInquiryId ?? 0),
    enabled: canView && selectedInquiryId != null,
  })
  const followUpsQuery = useQuery({
    ...marketingSupportQueries.followUps(userId, employeeId, selectedInquiryId ?? 0),
    enabled: canView && selectedInquiryId != null,
  })
  const inquiries = listQuery.data?.inquiries ?? []
  const total = listQuery.data?.total ?? 0
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE))
  const branches = routingQuery.data?.branches ?? []
  const agents = routingQuery.data?.agents ?? []
  const selectedInquiry = detailQuery.data

  const createForm = useForm({
    defaultValues: initialInquiryDraft,
    onSubmit: async ({ value }) => {
      const errors: Record<string, string> = {}
      if (!value.lead_name.trim()) errors.lead_name = 'Enter the customer’s name.'
      if (!value.phone.trim()) errors.phone = 'Enter a contact phone number.'
      if (!value.notes.trim()) errors.notes = 'Describe the customer’s request.'
      if (value.email.trim() && !/^\S+@\S+\.\S+$/.test(value.email.trim())) {
        errors.email = 'Enter a valid email address.'
      }
      setCreateValidation(errors)
      setCreateError('')
      if (Object.keys(errors).length) {
        setCreateStep(0)
        return
      }
      const input: SupportInquiryCreateInput = {
        lead_name: value.lead_name.trim(),
        phone: value.phone.trim(),
        email: value.email.trim(),
        notes: value.notes.trim(),
        source: value.source as SupportInquiryCreateInput['source'],
        channel: value.source,
        inquiry_type: value.inquiry_type as SupportInquiryCreateInput['inquiry_type'],
        priority: value.priority as SupportInquiryCreateInput['priority'],
        branch_id: value.branch_id ? Number(value.branch_id) : null,
        assigned_agent_id: value.assigned_agent_id ? Number(value.assigned_agent_id) : null,
      }
      try {
        const created = await marketingSupportApi.create(input)
        await queryClient.invalidateQueries({
          queryKey: marketingSupportQueryKeys.lists(userId, employeeId),
        })
        setCreateOpen(false)
        setCreateStep(0)
        setCreateValidation({})
        createForm.reset()
        toast.showToast({
          title: 'Inquiry created',
          description: `${created.lead_name} was added to the support queue.`,
          tone: 'success',
        })
      } catch (error) {
        setCreateError(presentError(error, 'form-submit').message)
      }
    },
  })

  const followUpForm = useForm({
    defaultValues: initialFollowUpFields(),
    onSubmit: async ({ value }) => {
      if (selectedInquiryId == null) return
      const errors: Record<string, string> = {}
      if (!value.action.trim()) errors.action = 'Describe the next action.'
      if (!value.date) errors.date = 'Choose a follow-up date.'
      if (!value.time) errors.time = 'Choose a follow-up time.'
      const scheduledAt = value.date && value.time ? localDateTime(value.date, value.time) : null
      if (value.date && value.time && !scheduledAt) errors.time = 'Choose a valid follow-up time.'
      setFollowUpValidation(errors)
      setFollowUpError('')
      if (Object.keys(errors).length || !scheduledAt) return
      const today = new Date()
      const todayKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`
      const tomorrow = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1)
      const tomorrowKey = `${tomorrow.getFullYear()}-${String(tomorrow.getMonth() + 1).padStart(2, '0')}-${String(tomorrow.getDate()).padStart(2, '0')}`
      const scheduleType =
        value.date < todayKey
          ? 'overdue'
          : value.date === todayKey
            ? 'today'
            : value.date === tomorrowKey
              ? 'tomorrow'
              : 'scheduled'
      const input: SupportFollowUpCreateInput = {
        inquiry_id: selectedInquiryId,
        agent_id: selectedInquiry?.assigned_agent_id ?? null,
        action: value.action.trim(),
        scheduled_at: scheduledAt.toISOString(),
        schedule_type: scheduleType,
        notes: value.notes.trim(),
      }
      try {
        await marketingSupportApi.createFollowUp(input)
        await Promise.all([
          queryClient.invalidateQueries({
            queryKey: marketingSupportQueryKeys.lists(userId, employeeId),
          }),
          queryClient.invalidateQueries({
            queryKey: marketingSupportQueryKeys.followUps(userId, employeeId, selectedInquiryId),
          }),
        ])
        setFollowUpOpen(false)
        followUpForm.reset()
        toast.showToast({
          title: 'Follow-up scheduled',
          description: 'The next action is saved on this inquiry.',
          tone: 'success',
        })
      } catch (error) {
        setFollowUpError(presentError(error, 'form-submit').message)
      }
    },
  })

  const assignMutation = useMutation({
    mutationFn: ({ inquiryId, agentId }: { inquiryId: number; agentId: number | null }) =>
      marketingSupportApi.assign(inquiryId, agentId),
    onSuccess: async (updated) => {
      setAssigneeDraft(updated.assigned_agent_id ? String(updated.assigned_agent_id) : '')
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: marketingSupportQueryKeys.lists(userId, employeeId),
        }),
        queryClient.invalidateQueries({
          queryKey: marketingSupportQueryKeys.detail(userId, employeeId, updated.id),
        }),
      ])
      toast.showToast({
        title: 'Assignment updated',
        description: `${updated.lead_name}’s inquiry assignment was saved.`,
        tone: 'success',
      })
    },
  })
  const statusMutation = useMutation({
    mutationFn: ({ inquiryId, status }: { inquiryId: number; status: SupportInquiryStatus }) =>
      marketingSupportApi.updateStatus(inquiryId, status),
    onSuccess: async (updated) => {
      setStatusDraft(updated.status)
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: marketingSupportQueryKeys.lists(userId, employeeId),
        }),
        queryClient.invalidateQueries({
          queryKey: marketingSupportQueryKeys.detail(userId, employeeId, updated.id),
        }),
      ])
      toast.showToast({
        title: 'Inquiry updated',
        description: `Status changed to ${labelFor(updated.status, SUPPORT_STATUSES)}.`,
        tone: 'success',
      })
    },
  })
  const completeFollowUpMutation = useMutation({
    mutationFn: (followUpId: number) =>
      marketingSupportApi.updateFollowUpStatus(followUpId, 'completed'),
    onSuccess: async () => {
      if (selectedInquiryId == null) return
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: marketingSupportQueryKeys.followUps(userId, employeeId, selectedInquiryId),
        }),
        queryClient.invalidateQueries({
          queryKey: marketingSupportQueryKeys.lists(userId, employeeId),
        }),
      ])
      toast.showToast({
        title: 'Follow-up completed',
        description: 'The follow-up was marked complete.',
        tone: 'success',
      })
    },
  })

  useEffect(() => {
    const q = searchDraft.trim().slice(0, 120)
    if (q === search.q) return
    const timer = window.setTimeout(() => {
      void navigate({
        to: '/marketing/support',
        search: (previous: MarketingSupportSearch) => ({ ...previous, q, page: 1 }),
        replace: true,
        resetScroll: false,
      })
    }, 250)
    return () => window.clearTimeout(timer)
  }, [navigate, search.q, searchDraft])

  function updateSearch(patch: Partial<MarketingSupportSearch>) {
    void navigate({
      to: '/marketing/support',
      search: (previous: MarketingSupportSearch) => ({ ...previous, ...patch }),
      resetScroll: false,
    })
  }

  function openCreate() {
    setCreateError('')
    setCreateValidation({})
    setCreateStep(0)
    setCreateOpen(true)
  }

  function openInquiry(inquiry: SupportInquiryDto) {
    statusMutation.reset()
    assignMutation.reset()
    setSelectedInquiryId(inquiry.id)
    setStatusDraft(inquiry.status)
    setAssigneeDraft(inquiry.assigned_agent_id ? String(inquiry.assigned_agent_id) : '')
  }

  function submitCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (createStep === 0) {
      const values = createForm.state.values
      const errors: Record<string, string> = {}
      if (!values.lead_name.trim()) errors.lead_name = 'Enter the customer’s name.'
      if (!values.phone.trim()) errors.phone = 'Enter a contact phone number.'
      if (!values.notes.trim()) errors.notes = 'Describe the customer’s request.'
      if (values.email.trim() && !/^\S+@\S+\.\S+$/.test(values.email.trim()))
        errors.email = 'Enter a valid email address.'
      setCreateValidation(errors)
      if (Object.keys(errors).length) return
      setCreateError('')
      setCreateStep(1)
      return
    }
    void createForm.handleSubmit()
  }

  if (!sessionQuery.isPending && !canView) {
    return (
      <PageLayout
        title="Customer support"
        leading={<Headset className="text-nav-area-marketing size-5" aria-hidden="true" />}
      >
        <Card>
          <EmptyState
            title="Support access required"
            description="Your account does not have permission to view customer support inquiries."
          />
        </Card>
      </PageLayout>
    )
  }

  const createSteps = [
    {
      id: 'request',
      label: 'Customer request',
      compactLabel: 'Request',
      title: 'Capture the request',
      detail: 'Record who contacted the team and what they need.',
    },
    {
      id: 'routing',
      label: 'Classification',
      compactLabel: 'Details',
      title: 'Classify and route',
      detail: 'Set priority, inquiry type, branch and owner.',
    },
  ] as const
  const options = routingQuery.data

  return (
    <PageLayout
      title="Customer support"
      actionsInline
      leading={<Headset className="text-nav-area-marketing size-5" aria-hidden="true" />}
      actions={
        canCreate ? (
          <Button
            onClick={openCreate}
            aria-label="Create inquiry"
            className="max-[480px]:min-h-9 max-[480px]:px-3 max-[361px]:size-9 max-[361px]:px-0"
          >
            <Plus className="size-4" aria-hidden="true" />
            <span className="max-[480px]:hidden">New inquiry</span>
            <span aria-hidden="true" className="hidden min-[361px]:max-[480px]:inline">
              New
            </span>
          </Button>
        ) : undefined
      }
    >
      <div className="space-y-5">
        <Card className="space-y-4">
          <div className="flex min-w-0 flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-overline text-primary font-semibold">Marketing &amp; Sales</p>
              <h2 className="text-h2 text-text-primary mt-1 font-semibold">Inquiry queue</h2>
              <p className="text-body-sm text-text-secondary mt-1">
                Review customer requests and keep the next action visible.
              </p>
            </div>
            <StatusChip
              label={
                listQuery.isPending
                  ? 'Loading'
                  : `${total} ${total === 1 ? 'inquiry' : 'inquiries'}`
              }
              tone="neutral"
            />
          </div>
          <div className="desktop:grid-cols-3 wide:grid-cols-4 grid min-w-0 grid-cols-2 gap-3 max-[359px]:grid-cols-1">
            <FormControl
              id="support-search"
              label="Search inquiries"
              className="desktop:col-span-1 col-span-full"
            >
              <div className="relative">
                <Search
                  className="text-text-muted pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2"
                  aria-hidden="true"
                />
                <TextInput
                  value={searchDraft}
                  onChange={(event) =>
                    setSearchDraftState({ routeQuery: search.q, value: event.target.value })
                  }
                  placeholder="Name, phone, email or request"
                  className="pl-9"
                />
              </div>
            </FormControl>
            <FormControl id="support-period" label="Created within">
              <DropdownSelect
                value={search.period}
                options={SUPPORT_PERIODS.map((item) => ({ ...item }))}
                onChange={(period) =>
                  updateSearch({ period: period as MarketingSupportSearch['period'], page: 1 })
                }
              />
            </FormControl>
            <FormControl id="support-status" label="Status">
              <DropdownSelect
                value={search.status}
                options={[{ value: 'all', label: 'All statuses' }, ...SUPPORT_STATUSES]}
                onChange={(status) =>
                  updateSearch({ status: status as MarketingSupportSearch['status'], page: 1 })
                }
              />
            </FormControl>
            <FormControl id="support-type" label="Inquiry type">
              <DropdownSelect
                value={search.inquiryType}
                options={[{ value: 'all', label: 'All types' }, ...SUPPORT_TYPES]}
                onChange={(inquiryType) =>
                  updateSearch({
                    inquiryType: inquiryType as MarketingSupportSearch['inquiryType'],
                    page: 1,
                  })
                }
              />
            </FormControl>
            <FormControl id="support-priority" label="Priority">
              <DropdownSelect
                value={search.priority}
                options={[{ value: 'all', label: 'All priorities' }, ...SUPPORT_PRIORITIES]}
                onChange={(priority) =>
                  updateSearch({
                    priority: priority as MarketingSupportSearch['priority'],
                    page: 1,
                  })
                }
              />
            </FormControl>
            <FormControl id="support-source" label="Source">
              <DropdownSelect
                value={search.source}
                options={[{ value: 'all', label: 'All sources' }, ...SUPPORT_SOURCES]}
                onChange={(source) =>
                  updateSearch({ source: source as MarketingSupportSearch['source'], page: 1 })
                }
              />
            </FormControl>
            <FormControl id="support-branch" label="Branch">
              <DropdownSelect
                value={search.branchId}
                options={[
                  { value: '', label: 'All branches' },
                  ...branches.map((branch) => ({ value: String(branch.id), label: branch.name })),
                ]}
                onChange={(branchId) => updateSearch({ branchId, page: 1 })}
                disabled={routingQuery.isPending || branches.length === 0}
              />
            </FormControl>
          </div>
          {routingQuery.isError ? (
            <SectionErrorState
              error={routingQuery.error}
              onRetry={() => void routingQuery.refetch()}
            />
          ) : null}
        </Card>

        {listQuery.isError && !listQuery.data ? (
          <Card>
            <ErrorState
              title="Support inquiries unavailable"
              error={listQuery.error}
              action={
                <Button variant="outline" onClick={() => void listQuery.refetch()}>
                  Try again
                </Button>
              }
            />
          </Card>
        ) : null}

        {listQuery.isPending ? (
          <div
            className="desktop:grid-cols-4 grid grid-cols-2 gap-3 max-[359px]:grid-cols-1"
            aria-label="Loading support metrics"
          >
            {Array.from({ length: 4 }, (_, index) => (
              <Skeleton key={index} className="rounded-control h-28" />
            ))}
          </div>
        ) : listQuery.data ? (
          <div className="desktop:grid-cols-4 grid grid-cols-2 gap-3 max-[359px]:grid-cols-1">
            <MetricCard
              icon={<UserRound className="size-5" aria-hidden="true" />}
              label="Open inquiries"
              value={listQuery.data.open_count}
              detail="In the selected results"
            />
            <MetricCard
              icon={<AlertCircle className="size-5" aria-hidden="true" />}
              label="New inquiries"
              value={listQuery.data.new_count}
              detail="Awaiting first contact"
            />
            <MetricCard
              icon={<Clock3 className="size-5" aria-hidden="true" />}
              label="Average first response"
              value={
                listQuery.data.response_count ? `${listQuery.data.avg_response_time} min` : '—'
              }
              detail={
                listQuery.data.response_count
                  ? `${listQuery.data.response_count} responses recorded`
                  : 'No response times recorded'
              }
            />
            <MetricCard
              icon={<CalendarClock className="size-5" aria-hidden="true" />}
              label="Pending follow-ups"
              value={listQuery.data.pending_followups}
              detail="Across these inquiries"
            />
          </div>
        ) : null}

        <Card className="space-y-4">
          <div className="border-border-subtle flex min-w-0 flex-wrap items-center justify-between gap-3 border-b pb-3">
            <div>
              <h2 className="text-h2 text-text-primary font-semibold">Customer inquiries</h2>
              <p className="text-body-sm text-text-secondary mt-1">
                Select an inquiry to review contact details, update its status or schedule a
                follow-up.
              </p>
            </div>
            <span className="text-caption text-text-secondary">
              {listQuery.isFetching && listQuery.data ? 'Updating…' : `${total} results`}
            </span>
          </div>
          {listQuery.isPending ? (
            <div className="space-y-3" aria-label="Loading inquiries">
              {Array.from({ length: 4 }, (_, index) => (
                <Skeleton key={index} className="rounded-control h-32" />
              ))}
            </div>
          ) : listQuery.isError && !listQuery.data ? null : inquiries.length === 0 ? (
            <EmptyState
              title="No inquiries match these filters"
              description="Try a broader search or create a new inquiry."
              action={
                canCreate ? (
                  <Button
                    onClick={openCreate}
                    leadingIcon={<Plus className="size-4" aria-hidden="true" />}
                  >
                    New inquiry
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <ul className="space-y-3">
              {inquiries.map((inquiry) => (
                <InquiryCard
                  key={inquiry.id}
                  inquiry={inquiry}
                  onOpen={() => openInquiry(inquiry)}
                />
              ))}
            </ul>
          )}
          {pageCount > 1 ? (
            <div className="border-border-subtle flex flex-wrap items-center justify-between gap-3 border-t pt-3">
              <p className="text-caption text-text-secondary">
                Page {search.page} of {pageCount}
              </p>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={search.page <= 1}
                  onClick={() => updateSearch({ page: search.page - 1 })}
                  leadingIcon={<ChevronLeft className="size-4" aria-hidden="true" />}
                >
                  Previous
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={search.page >= pageCount}
                  onClick={() => updateSearch({ page: search.page + 1 })}
                  leadingIcon={<ChevronRight className="size-4" aria-hidden="true" />}
                >
                  Next
                </Button>
              </div>
            </div>
          ) : null}
        </Card>
      </div>

      <Dialog
        open={createOpen}
        onOpenChange={(open) => {
          if (!open && !createForm.state.isSubmitting) setCreateOpen(false)
        }}
        title="Create support inquiry"
        description="Capture the customer request and route it to the right team."
        size="lg"
        fitContent
        compactOnMobile
        dismissDisabled={createForm.state.isSubmitting}
        footer={
          <CreationFlowActions>
            <Button
              variant="outline"
              onClick={() => setCreateOpen(false)}
              disabled={createForm.state.isSubmitting}
            >
              Cancel
            </Button>
            {createStep === 1 ? (
              <Button
                variant="outline"
                onClick={() => {
                  setCreateStep(0)
                  setCreateError('')
                }}
                disabled={createForm.state.isSubmitting}
              >
                Back
              </Button>
            ) : null}
            <Button
              type="submit"
              form="support-create-form"
              isLoading={createForm.state.isSubmitting}
              leadingIcon={
                createStep === 1 ? (
                  <Plus className="size-4" aria-hidden="true" />
                ) : (
                  <ChevronRight className="size-4" aria-hidden="true" />
                )
              }
            >
              {createStep === 1 ? 'Create inquiry' : 'Continue'}
            </Button>
          </CreationFlowActions>
        }
      >
        <form id="support-create-form" noValidate onSubmit={submitCreate} className="space-y-5">
          <CreationFlowStepper
            steps={createSteps}
            currentStep={createStep}
            maxSelectableStep={createStep}
            onStepSelect={setCreateStep}
            ariaLabel="Create support inquiry"
            variant="horizontal"
            eyebrow="New inquiry"
          />
          {createStep === 0 ? (
            <FormSection className="grid gap-4">
              <createForm.Field name="lead_name">
                {(field) => (
                  <FormControl
                    id="support-create-name"
                    label="Customer name"
                    required
                    error={createValidation.lead_name}
                  >
                    <TextInput
                      value={field.state.value}
                      onChange={(event) => {
                        field.handleChange(event.target.value)
                        setCreateValidation((current) => ({ ...current, lead_name: '' }))
                      }}
                      autoComplete="name"
                    />
                  </FormControl>
                )}
              </createForm.Field>
              <div className="tablet:grid-cols-2 grid gap-4">
                <createForm.Field name="phone">
                  {(field) => (
                    <FormControl
                      id="support-create-phone"
                      label="Phone number"
                      required
                      error={createValidation.phone}
                    >
                      <TextInput
                        type="tel"
                        value={field.state.value}
                        onChange={(event) => {
                          field.handleChange(event.target.value)
                          setCreateValidation((current) => ({ ...current, phone: '' }))
                        }}
                        autoComplete="tel"
                      />
                    </FormControl>
                  )}
                </createForm.Field>
                <createForm.Field name="email">
                  {(field) => (
                    <FormControl
                      id="support-create-email"
                      label="Email address"
                      error={createValidation.email}
                    >
                      <TextInput
                        type="email"
                        value={field.state.value}
                        onChange={(event) => {
                          field.handleChange(event.target.value)
                          setCreateValidation((current) => ({ ...current, email: '' }))
                        }}
                        autoComplete="email"
                      />
                    </FormControl>
                  )}
                </createForm.Field>
              </div>
              <createForm.Field name="notes">
                {(field) => (
                  <FormControl
                    id="support-create-notes"
                    label="Customer request"
                    required
                    description="Summarize the issue or question. Keep private or sensitive details out unless they are needed to resolve it."
                    error={createValidation.notes}
                  >
                    <TextArea
                      rows={4}
                      value={field.state.value}
                      onChange={(event) => {
                        field.handleChange(event.target.value)
                        setCreateValidation((current) => ({ ...current, notes: '' }))
                      }}
                    />
                  </FormControl>
                )}
              </createForm.Field>
            </FormSection>
          ) : (
            <FormSection className="grid grid-cols-2 gap-4 max-[359px]:grid-cols-1">
              {createError ? (
                <Alert
                  className="col-span-full"
                  tone="danger"
                  role="alert"
                  title="Inquiry could not be created"
                >
                  {createError} Your entries are still here.
                </Alert>
              ) : null}
              <createForm.Field name="inquiry_type">
                {(field) => (
                  <FormControl id="support-create-type" label="Inquiry type">
                    <DropdownSelect
                      value={field.state.value}
                      options={[...SUPPORT_TYPES]}
                      onChange={(value) => field.handleChange(value)}
                    />
                  </FormControl>
                )}
              </createForm.Field>
              <createForm.Field name="priority">
                {(field) => (
                  <FormControl id="support-create-priority" label="Priority">
                    <DropdownSelect
                      value={field.state.value}
                      options={[...SUPPORT_PRIORITIES]}
                      onChange={(value) => field.handleChange(value)}
                    />
                  </FormControl>
                )}
              </createForm.Field>
              <createForm.Field name="source">
                {(field) => (
                  <FormControl id="support-create-source" label="Source">
                    <DropdownSelect
                      value={field.state.value}
                      options={[...SUPPORT_SOURCES]}
                      onChange={(value) => field.handleChange(value)}
                    />
                  </FormControl>
                )}
              </createForm.Field>
              <createForm.Field name="branch_id">
                {(field) => (
                  <FormControl id="support-create-branch" label="Branch">
                    <DropdownSelect
                      value={field.state.value}
                      options={[
                        { value: '', label: 'Not specified' },
                        ...branches.map((branch) => ({
                          value: String(branch.id),
                          label: branch.name,
                        })),
                      ]}
                      onChange={(value) => {
                        field.handleChange(value)
                        createForm.setFieldValue('assigned_agent_id', '')
                      }}
                      disabled={routingQuery.isPending || !options?.branches.length}
                    />
                  </FormControl>
                )}
              </createForm.Field>
              <createForm.Field name="assigned_agent_id">
                {(field) => (
                  <createForm.Subscribe selector={(state) => state.values.branch_id}>
                    {(branchId) => {
                      const eligibleAgents = agentOptions(agents, branchId)
                      return (
                        <FormControl
                          id="support-create-agent"
                          label="Assigned agent"
                          className="col-span-full"
                        >
                          <DropdownSelect
                            value={field.state.value}
                            options={[{ value: '', label: 'Leave unassigned' }, ...eligibleAgents]}
                            onChange={(value) => field.handleChange(value)}
                            disabled={routingQuery.isPending || agents.length === 0}
                          />
                        </FormControl>
                      )
                    }}
                  </createForm.Subscribe>
                )}
              </createForm.Field>
              {routingQuery.isError ? (
                <div className="tablet:col-span-2">
                  <SectionErrorState
                    error={routingQuery.error}
                    onRetry={() => void routingQuery.refetch()}
                  />
                </div>
              ) : null}
            </FormSection>
          )}
        </form>
      </Dialog>

      <Dialog
        open={selectedInquiryId != null}
        onOpenChange={(open) => {
          if (!open) setSelectedInquiryId(null)
        }}
        title={selectedInquiry ? `Inquiry #${selectedInquiry.id}` : 'Inquiry details'}
        description={selectedInquiry?.lead_name ?? 'Review request details and next steps.'}
        size="lg"
        fitContent
        compactOnMobile
        footer={
          selectedInquiry && canUpdate ? (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <Button
                variant="outline"
                onClick={() => {
                  setFollowUpError('')
                  setFollowUpOpen(true)
                }}
                leadingIcon={<CalendarClock className="size-4" aria-hidden="true" />}
              >
                Schedule follow-up
              </Button>
              <Button
                onClick={() => {
                  if (
                    statusDraft &&
                    statusDraft !== selectedInquiry.status &&
                    !statusMutation.isPending
                  ) {
                    statusMutation.mutate({ inquiryId: selectedInquiry.id, status: statusDraft })
                  }
                }}
                disabled={
                  !statusDraft || statusDraft === selectedInquiry.status || statusMutation.isPending
                }
                isLoading={statusMutation.isPending}
                leadingIcon={<Check className="size-4" aria-hidden="true" />}
              >
                Save status
              </Button>
            </div>
          ) : undefined
        }
      >
        {detailQuery.isPending ? (
          <Skeleton className="rounded-control h-72" />
        ) : detailQuery.isError ? (
          <ErrorState
            title="Inquiry details unavailable"
            error={detailQuery.error}
            action={
              <Button variant="outline" onClick={() => void detailQuery.refetch()}>
                Try again
              </Button>
            }
          />
        ) : selectedInquiry ? (
          <div className="space-y-5">
            {statusMutation.isError ? (
              <Alert tone="danger" role="alert" title="Status was not updated">
                {presentError(statusMutation.error, 'form-submit').message}
              </Alert>
            ) : null}
            {assignMutation.isError ? (
              <Alert tone="danger" title="Assignment was not updated">
                {presentError(assignMutation.error, 'form-submit').message}
              </Alert>
            ) : null}
            <Card className="bg-primary-subtle/25 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="text-h2 text-text-primary font-semibold break-words">
                    {selectedInquiry.lead_name}
                  </h3>
                  <p className="text-body-sm text-text-secondary mt-1">
                    {labelFor(selectedInquiry.inquiry_type, SUPPORT_TYPES)} ·{' '}
                    {labelFor(selectedInquiry.source, SUPPORT_SOURCES)} · Created{' '}
                    {formatDate(selectedInquiry.created_at, true)}
                  </p>
                </div>
                <StatusChip
                  label={labelFor(selectedInquiry.status, SUPPORT_STATUSES)}
                  tone={STATUS_TONES[selectedInquiry.status]}
                />
              </div>
              <div className="flex flex-wrap gap-2">
                {selectedInquiry.phone ? (
                  <a
                    className="rounded-control border-border-subtle bg-surface text-primary text-body-sm inline-flex min-h-10 items-center gap-2 border px-3 font-medium"
                    href={`tel:${selectedInquiry.phone}`}
                  >
                    <Phone className="size-4" aria-hidden="true" />
                    {selectedInquiry.phone}
                  </a>
                ) : null}
                {selectedInquiry.email ? (
                  <a
                    className="rounded-control border-border-subtle bg-surface text-primary text-body-sm inline-flex min-h-10 min-w-0 items-center gap-2 border px-3 font-medium break-all"
                    href={`mailto:${selectedInquiry.email}`}
                  >
                    <Mail className="size-4 shrink-0" aria-hidden="true" />
                    {selectedInquiry.email}
                  </a>
                ) : null}
              </div>
            </Card>
            <div className="tablet:grid-cols-2 grid gap-3">
              <DetailItem
                label="Priority"
                value={labelFor(selectedInquiry.priority, SUPPORT_PRIORITIES)}
              />
              <DetailItem
                label="Response time"
                value={
                  selectedInquiry.response_time_minutes == null
                    ? 'Not recorded'
                    : `${selectedInquiry.response_time_minutes} minutes`
                }
              />
              <DetailItem label="Branch" value={selectedInquiry.branch_name ?? 'Not specified'} />
              <DetailItem
                label="Assigned agent"
                value={selectedInquiry.assigned_agent ?? 'Unassigned'}
              />
              <DetailItem
                label="First contact"
                value={formatDate(selectedInquiry.first_contact_at, true)}
              />
              <DetailItem label="Resolved" value={formatDate(selectedInquiry.resolved_at, true)} />
            </div>
            <Card className="space-y-3">
              <h3 className="text-label text-text-primary font-semibold">Customer request</h3>
              <p className="text-body-sm text-text-secondary whitespace-pre-wrap">
                {selectedInquiry.notes || 'No request details were recorded.'}
              </p>
              {selectedInquiry.is_missed ? (
                <Alert tone="warning" title="First response overdue">
                  This new inquiry has been waiting more than 30 minutes for first contact.
                </Alert>
              ) : null}
            </Card>
            {canUpdate ? (
              <FormSection className="tablet:grid-cols-2 grid gap-4">
                <FormControl id="support-detail-status" label="Status">
                  <DropdownSelect
                    value={statusDraft || selectedInquiry.status}
                    options={[...SUPPORT_STATUSES]}
                    onChange={(value) => {
                      statusMutation.reset()
                      setStatusDraft(value as SupportInquiryStatus)
                    }}
                  />
                </FormControl>
                <FormControl id="support-detail-agent" label="Assigned agent">
                  <DropdownSelect
                    value={assigneeDraft}
                    options={[
                      { value: '', label: 'Leave unassigned' },
                      ...agentOptions(
                        agents,
                        selectedInquiry.branch_id ? String(selectedInquiry.branch_id) : '',
                      ),
                    ]}
                    onChange={setAssigneeDraft}
                    disabled={routingQuery.isPending || agents.length === 0}
                  />
                </FormControl>
                <div className="tablet:col-span-2 flex flex-wrap gap-2">
                  <Button
                    variant="outline"
                    onClick={() => {
                      if (
                        assigneeDraft !==
                        (selectedInquiry.assigned_agent_id
                          ? String(selectedInquiry.assigned_agent_id)
                          : '')
                      )
                        assignMutation.mutate({
                          inquiryId: selectedInquiry.id,
                          agentId: assigneeDraft ? Number(assigneeDraft) : null,
                        })
                    }}
                    isLoading={assignMutation.isPending}
                    leadingIcon={<UserRoundCog className="size-4" aria-hidden="true" />}
                  >
                    Save assignment
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() =>
                      statusMutation.mutate({ inquiryId: selectedInquiry.id, status: 'escalated' })
                    }
                    disabled={selectedInquiry.status === 'escalated' || statusMutation.isPending}
                  >
                    Escalate
                  </Button>
                </div>
              </FormSection>
            ) : null}
            <Card className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-overline text-primary font-semibold">Next actions</p>
                  <h3 className="text-h3 text-text-primary mt-1 font-semibold">Follow-ups</h3>
                </div>
                {canUpdate ? (
                  <Button
                    size="sm"
                    onClick={() => {
                      setFollowUpError('')
                      setFollowUpOpen(true)
                    }}
                    leadingIcon={<Plus className="size-4" aria-hidden="true" />}
                  >
                    Add follow-up
                  </Button>
                ) : null}
              </div>
              {followUpsQuery.isPending ? (
                <Skeleton className="rounded-control h-20" />
              ) : followUpsQuery.isError ? (
                <SectionErrorState
                  error={followUpsQuery.error}
                  onRetry={() => void followUpsQuery.refetch()}
                />
              ) : followUpsQuery.data?.length ? (
                <ul className="divide-border-subtle divide-y">
                  {followUpsQuery.data.map((followUp) => (
                    <li
                      key={followUp.id}
                      className="flex flex-wrap items-start justify-between gap-3 py-3 first:pt-0 last:pb-0"
                    >
                      <div className="min-w-0">
                        <p className="text-body-sm text-text-primary font-semibold">
                          {followUp.action}
                        </p>
                        <p className="text-caption text-text-secondary mt-1">
                          {formatDate(followUp.scheduled_at, true)} ·{' '}
                          {followUp.agent ?? 'Unassigned'}
                        </p>
                        {followUp.notes ? (
                          <p className="text-caption text-text-muted mt-1 whitespace-pre-wrap">
                            {followUp.notes}
                          </p>
                        ) : null}
                      </div>
                      <div className="flex items-center gap-2">
                        <StatusChip
                          dense
                          label={labelFor(followUp.status, [
                            { value: 'pending', label: 'Pending' },
                            { value: 'completed', label: 'Completed' },
                            { value: 'missed', label: 'Missed' },
                            { value: 'cancelled', label: 'Cancelled' },
                          ])}
                          tone={
                            followUp.status === 'completed'
                              ? 'success'
                              : followUp.status === 'missed'
                                ? 'danger'
                                : 'neutral'
                          }
                        />
                        {canUpdate && followUp.status === 'pending' ? (
                          <Button
                            size="sm"
                            variant="outline"
                            isLoading={completeFollowUpMutation.isPending}
                            onClick={() => completeFollowUpMutation.mutate(followUp.id)}
                          >
                            Complete
                          </Button>
                        ) : null}
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-body-sm text-text-secondary">
                  No follow-ups are scheduled for this inquiry.
                </p>
              )}
              {completeFollowUpMutation.isError ? (
                <Alert tone="danger" title="Follow-up was not updated">
                  {presentError(completeFollowUpMutation.error, 'form-submit').message}
                </Alert>
              ) : null}
            </Card>
          </div>
        ) : null}
      </Dialog>

      <Dialog
        open={followUpOpen}
        onOpenChange={(open) => {
          if (!open && !followUpForm.state.isSubmitting) setFollowUpOpen(false)
        }}
        title="Schedule a follow-up"
        description={
          selectedInquiry
            ? `Set the next action for ${selectedInquiry.lead_name}.`
            : 'Set a date and next action.'
        }
        size="md"
        fitContent
        compactOnMobile
        dismissDisabled={followUpForm.state.isSubmitting}
        footer={
          <CreationFlowActions>
            <Button variant="outline" onClick={() => setFollowUpOpen(false)}>
              Cancel
            </Button>
            <Button
              type="submit"
              form="support-followup-form"
              isLoading={followUpForm.state.isSubmitting}
              leadingIcon={<Check className="size-4" aria-hidden="true" />}
            >
              Save follow-up
            </Button>
          </CreationFlowActions>
        }
      >
        <form
          id="support-followup-form"
          onSubmit={(event) => {
            event.preventDefault()
            void followUpForm.handleSubmit()
          }}
          className="space-y-4"
        >
          <FormSection className="space-y-4">
            {followUpError ? (
              <Alert tone="danger" role="alert" title="Follow-up could not be saved">
                {followUpError} Your entries are still here.
              </Alert>
            ) : null}
            <followUpForm.Field name="action">
              {(field) => (
                <FormControl
                  id="support-followup-action"
                  label="Next action"
                  required
                  error={followUpValidation.action}
                >
                  <TextInput
                    value={field.state.value}
                    onChange={(event) => {
                      field.handleChange(event.target.value)
                      setFollowUpValidation((current) => ({ ...current, action: '' }))
                    }}
                    placeholder="e.g. Call to confirm the delivery date"
                  />
                </FormControl>
              )}
            </followUpForm.Field>
            <div className="tablet:grid-cols-2 grid gap-4">
              <followUpForm.Field name="date">
                {(field) => (
                  <FormControl
                    id="support-followup-date"
                    label="Follow-up date"
                    required
                    error={followUpValidation.date}
                  >
                    <DatePickerField
                      value={field.state.value}
                      onValueChange={(value) => {
                        field.handleChange(value)
                        setFollowUpValidation((current) => ({ ...current, date: '' }))
                      }}
                    />
                  </FormControl>
                )}
              </followUpForm.Field>
              <followUpForm.Field name="time">
                {(field) => (
                  <FormControl
                    id="support-followup-time"
                    label="Follow-up time"
                    required
                    error={followUpValidation.time}
                  >
                    <TimePickerField
                      value={field.state.value}
                      onValueChange={(value) => {
                        field.handleChange(value)
                        setFollowUpValidation((current) => ({ ...current, time: '' }))
                      }}
                    />
                  </FormControl>
                )}
              </followUpForm.Field>
            </div>
            <followUpForm.Field name="notes">
              {(field) => (
                <FormControl id="support-followup-notes" label="Notes">
                  <TextArea
                    rows={3}
                    value={field.state.value}
                    onChange={(event) => field.handleChange(event.target.value)}
                  />
                </FormControl>
              )}
            </followUpForm.Field>
          </FormSection>
        </form>
      </Dialog>
    </PageLayout>
  )
}

function InquiryCard({ inquiry, onOpen }: { inquiry: SupportInquiryDto; onOpen: () => void }) {
  return (
    <li>
      <Card className="bg-surface-muted/20 hover:border-primary/30 space-y-3 transition-colors">
        <div className="flex min-w-0 items-start justify-between gap-3">
          <div className="flex min-w-0 items-start gap-3">
            <span className="bg-primary-subtle text-primary rounded-control mt-0.5 flex size-10 shrink-0 items-center justify-center">
              <UserRound className="size-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h3 className="text-label text-text-primary font-semibold break-words">
                {inquiry.lead_name}
              </h3>
              <p className="text-caption text-text-secondary mt-1">
                Inquiry #{inquiry.id} · {labelFor(inquiry.inquiry_type, SUPPORT_TYPES)} ·{' '}
                {formatDate(inquiry.created_at, true)}
              </p>
            </div>
          </div>
          <div className="flex shrink-0 flex-col items-end gap-1.5">
            <StatusChip
              dense
              label={labelFor(inquiry.status, SUPPORT_STATUSES)}
              tone={STATUS_TONES[inquiry.status]}
            />
            <StatusChip
              dense
              label={labelFor(inquiry.priority, SUPPORT_PRIORITIES)}
              tone={
                inquiry.priority === 'urgent' || inquiry.priority === 'high'
                  ? 'danger'
                  : inquiry.priority === 'medium'
                    ? 'warning'
                    : 'neutral'
              }
            />
          </div>
        </div>
        <p className="text-body-sm text-text-secondary line-clamp-2 whitespace-pre-wrap">
          {inquiry.notes || 'No request details were recorded.'}
        </p>
        <div className="text-caption text-text-secondary flex flex-wrap gap-x-4 gap-y-1">
          {inquiry.phone ? (
            <span className="inline-flex items-center gap-1.5">
              <Phone className="size-3.5" aria-hidden="true" />
              {inquiry.phone}
            </span>
          ) : null}
          {inquiry.branch_name ? (
            <span className="inline-flex items-center gap-1.5">
              <Building2 className="size-3.5" aria-hidden="true" />
              {inquiry.branch_name}
            </span>
          ) : null}
          <span className="inline-flex items-center gap-1.5">
            <UserRoundCog className="size-3.5" aria-hidden="true" />
            {inquiry.assigned_agent ?? 'Unassigned'}
          </span>
          {inquiry.is_missed ? (
            <StatusChip dense label="First response overdue" tone="danger" />
          ) : null}
        </div>
        <div className="border-border-subtle flex flex-wrap items-center justify-between gap-3 border-t pt-3">
          <span className="text-caption text-text-muted">
            {inquiry.response_time_minutes == null
              ? 'No first response recorded'
              : `First response in ${inquiry.response_time_minutes} min`}
          </span>
          <Button
            variant="outline"
            size="sm"
            onClick={onOpen}
            leadingIcon={<ArrowUpRight className="size-4" aria-hidden="true" />}
          >
            View inquiry
          </Button>
        </div>
      </Card>
    </li>
  )
}

function DetailItem({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-control border-border-subtle bg-surface-muted/35 min-w-0 border p-3">
      <p className="text-caption text-text-secondary">{label}</p>
      <p className="text-body-sm text-text-primary mt-1 break-words">{value}</p>
    </div>
  )
}
