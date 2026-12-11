import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
} from '@tanstack/react-router'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createElement, type ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { AUTH_SESSION_QUERY_KEY, type AuthenticatedSession } from '@/shared/auth/session'
import { ToastProvider } from '@/shared/feedback/toast-provider'
import {
  partnerPlacementApi,
  type MediaPlacement,
  type PartnerPlacementPage,
  type PartnerCommission,
  type PartnerPortfolioItem,
  type PartnerReferral,
  type PartnerTaskReport,
  type PartnerWorkTask,
} from '../features/partner-placements/partner-placements.api'
import {
  MarketingMediaRegisterPage,
  MarketingPartnerWorkPortalPage,
  MarketingRealtorNetworkPage,
} from './partner-placement-pages'
import { PartnerMarketingWork } from '@/modules/partners/components/partner-marketing-work'
import { validateMarketingPartnerPortalSearch } from '../features/partner-placements/partner-portal.search'

Object.defineProperty(HTMLDialogElement.prototype, 'showModal', {
  configurable: true,
  value(this: HTMLDialogElement) {
    this.setAttribute('open', '')
  },
})
Object.defineProperty(HTMLDialogElement.prototype, 'close', {
  configurable: true,
  value(this: HTMLDialogElement) {
    this.removeAttribute('open')
    this.dispatchEvent(new Event('close'))
  },
})

function session(permissions: Record<string, string[]>): AuthenticatedSession {
  return {
    user: {
      id: 7,
      email: 'staff@example.test',
      username: 'staff',
      first_name: 'Sam',
      last_name: 'Staff',
      is_verified: true,
      created_at: '2026-12-01T00:00:00Z',
      role: null,
      permissions: {},
    },
    employee: {
      id: 23,
      user_id: 7,
      employee_id: 'EMP-007',
      username: 'staff',
      email: 'staff@example.test',
      first_name: 'Sam',
      last_name: 'Staff',
    },
    roles: [],
    permissions,
  }
}

function renderWithProviders(
  element: ReactNode,
  permissions: Record<string, string[]> = { marketing_campaigns: ['list', 'create', 'update'] },
  initialEntry = '/marketing/partner-portal',
) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false } },
  })
  queryClient.setQueryData(AUTH_SESSION_QUERY_KEY, session(permissions))
  const rootRoute = createRootRoute({ component: () => <Outlet /> })
  const protectedRoute = createRoute({
    getParentRoute: () => rootRoute,
    id: '_protected',
    component: () => <Outlet />,
  })
  const pageRoute = createRoute({
    getParentRoute: () => protectedRoute,
    path: '/marketing/partner-portal',
    validateSearch: validateMarketingPartnerPortalSearch,
    component: () => element,
  })
  const router = createRouter({
    routeTree: rootRoute.addChildren([protectedRoute.addChildren([pageRoute])]),
    history: createMemoryHistory({ initialEntries: [initialEntry] }),
  })
  const result = render(
    createElement(
      QueryClientProvider,
      { client: queryClient },
      createElement(ToastProvider, null, createElement(RouterProvider, { router })),
    ) as ReactNode,
  )
  return { ...result, queryClient }
}

const partner: PartnerPortfolioItem = {
  id: 17,
  code: 'BOM-REA-017',
  name: 'Ada Partner',
  email: 'ada.partner@example.test',
  phone: '+2348000000017',
  partner_role: 'realtor',
  category: 'real_estate',
  status: 'active',
  kyc_status: 'verified',
  primary_branch_id: 2,
  primary_branch_name: 'Enugu',
  referred_leads: 3,
  won_leads: 1,
  closed_revenue: '12500000.00',
  open_tasks: 2,
  pending_commission: '250000.00',
  paid_commission: '100000.00',
}

const report: PartnerTaskReport = {
  id: 81,
  task_id: 41,
  task_title: 'Open house outreach',
  partner_id: partner.id,
  partner_name: partner.name,
  reach: 0,
  lead_count: 0,
  requires_reach: true,
  requires_lead_count: true,
  note: 'The event is complete.',
  status: 'submitted',
  review_note: '',
  reviewed_by_name: null,
  reviewed_at: null,
  created_at: '2026-12-07T10:00:00Z',
  evidence: [
    {
      id: 88,
      original_filename: 'event-proof.pdf',
      content_type: 'application/pdf',
      size: 128,
      created_at: '2026-12-07T10:00:00Z',
      download_url: '/api/v1/marketing/partner-operations/reports/81/evidence/88/download',
    },
  ],
}

const task: PartnerWorkTask = {
  id: 41,
  partner_id: partner.id,
  partner_name: partner.name,
  partner_email: partner.email,
  partner_role: 'realtor',
  campaign_id: null,
  campaign_name: '',
  partner_type: 'realtor',
  title: 'Open house outreach',
  objective: 'Invite qualified buyers to the viewing.',
  due_date: '2026-12-15',
  fee: '25000.00',
  proof_requirement: 'Share the attendance and follow-up outcomes.',
  tracking_url: '',
  status: 'report_submitted',
  assigned_by_id: 7,
  assigned_by_name: 'Sam Staff',
  requires_reach: true,
  requires_lead_count: true,
  report_count: 1,
  reports: [report],
  history: [],
  created_at: '2026-12-01T10:00:00Z',
  updated_at: '2026-12-07T10:00:00Z',
}

const placement: MediaPlacement = {
  id: 9,
  placement_code: 'MED-00009',
  placement_type: 'billboard',
  placement_type_display: 'Billboard',
  name: 'Enugu city-centre board',
  vendor: 'Local Media Ltd',
  location: 'Enugu',
  ownership: 'rented',
  ownership_display: 'Rented',
  amount_paid: '180000.00',
  start_date: '2026-11-01',
  end_date: '2026-12-20',
  days_remaining: 12,
  expiry_state: 'expiring_soon',
  status: 'active',
  status_display: 'Active',
  campaign_id: null,
  campaign_name: '',
  branch_id: 2,
  branch_name: 'Enugu',
  division: 'real_estate',
  notes: '',
  evidence: [
    {
      id: 19,
      original_filename: 'billboard-proof.pdf',
      content_type: 'application/pdf',
      size: 128,
      created_at: '2026-12-01T08:00:00Z',
      download_url: '/api/v1/marketing/partner-operations/placements/9/evidence/19/download',
    },
  ],
  created_at: '2026-11-01T08:00:00Z',
  updated_at: '2026-11-01T08:00:00Z',
}

const referral: PartnerReferral = {
  id: 51,
  full_name: 'Bisi Nwankwo',
  phone: '+234 800 000 9003',
  email: 'bisi.nwankwo@example.test',
  status: 'new',
  status_display: 'New',
  estimated_value: '6200000.00',
  branch_id: 2,
  branch_name: 'Enugu',
  partner_id: partner.id,
  partner_name: partner.name,
  campaign_id: null,
  campaign_name: '',
  created_at: '2026-12-08T10:00:00Z',
  next_action: '',
  next_follow_up_at: null,
}

function page<T>(items: T[]): PartnerPlacementPage<T> {
  return { count: items.length, limit: 50, offset: 0, items }
}

describe('Marketing partner placement pages', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  afterEach(() => vi.restoreAllMocks())

  it('shows media placement expiry and opens the design-system record dialog', async () => {
    const user = userEvent.setup()
    vi.spyOn(partnerPlacementApi, 'placementChoices').mockResolvedValue({
      placement_types: [{ value: 'billboard', label: 'Billboard' }],
      ownerships: [{ value: 'rented', label: 'Rented' }],
      statuses: [{ value: 'active', label: 'Active' }],
      divisions: [{ value: 'real_estate', label: 'Real Estate' }],
      branches: [{ id: 2, name: 'Enugu', code: 'ENU' }],
      campaigns: [],
      expiry_window_days: 30,
    })
    vi.spyOn(partnerPlacementApi, 'placements').mockResolvedValue(page([placement]))
    const createPlacement = vi
      .spyOn(partnerPlacementApi, 'createPlacement')
      .mockResolvedValue(placement)
    vi.spyOn(partnerPlacementApi, 'placementDashboard').mockResolvedValue({
      kpis: {
        total_placements: 1,
        active_placements: 1,
        expiring_soon: 1,
        expired: 0,
        total_spend: '180000.00',
      },
      expiry_window_days: 30,
    })

    renderWithProviders(<MarketingMediaRegisterPage />)

    expect(await screen.findByText('Enugu city-centre board')).toBeInTheDocument()
    expect(screen.getByText('Expiring soon')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Download billboard-proof.pdf' })).toHaveAttribute(
      'href',
      '/api/v1/marketing/partner-operations/placements/9/evidence/19/download',
    )
    await user.click(screen.getByRole('button', { name: 'Create media placement' }))
    const dialog = screen.getByRole('dialog', { name: 'Record media placement' })
    expect(dialog).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Create placement' })).toBeDisabled()
    const evidenceInput = dialog.querySelector<HTMLInputElement>('input[type="file"]')
    expect(evidenceInput).not.toBeNull()
    await user.upload(
      evidenceInput!,
      Array.from({ length: 11 }, (_, index) => new File(['proof'], `proof-${index}.pdf`)),
    )
    expect(within(dialog).getByRole('alert')).toHaveTextContent('Attach no more than 10 files.')
    expect(screen.getByRole('button', { name: 'Create placement' })).toBeDisabled()
    expect(createPlacement).not.toHaveBeenCalled()
  })

  it('does not fetch Marketing data without list permission', async () => {
    const loadPlacements = vi.spyOn(partnerPlacementApi, 'placements').mockResolvedValue(page([]))
    renderWithProviders(<MarketingMediaRegisterPage />, { marketing_campaigns: ['create'] })

    expect(await screen.findByText('Marketing access required')).toBeInTheDocument()
    expect(loadPlacements).not.toHaveBeenCalled()
  })

  it('shows explicitly requested zero metrics while reviewing a partner report', async () => {
    const user = userEvent.setup()
    vi.spyOn(partnerPlacementApi, 'portfolio').mockResolvedValue(page([partner]))
    vi.spyOn(partnerPlacementApi, 'tasks').mockResolvedValue(page([task]))

    renderWithProviders(<MarketingPartnerWorkPortalPage />)

    await user.click(await screen.findByRole('button', { name: 'Review report' }))
    const dialog = screen.getByRole('dialog', { name: 'Review partner report' })
    expect(within(dialog).getByRole('link', { name: 'event-proof.pdf' })).toHaveAttribute(
      'href',
      '/api/v1/marketing/partner-operations/reports/81/evidence/88/download',
    )
    expect(within(dialog).getByText('Reach')).toBeInTheDocument()
    expect(within(dialog).getByText('Leads')).toBeInTheDocument()
    expect(within(dialog).getAllByText('0')).toHaveLength(2)
  })

  it('opens the linked submitted report from a staff notification URL', async () => {
    vi.spyOn(partnerPlacementApi, 'portfolio').mockResolvedValue(page([partner]))
    vi.spyOn(partnerPlacementApi, 'tasks').mockResolvedValue(page([task]))

    renderWithProviders(
      <MarketingPartnerWorkPortalPage />,
      { marketing_campaigns: ['list', 'update'] },
      '/marketing/partner-portal?task_id=41&report_id=81',
    )

    const dialog = await screen.findByRole('dialog', { name: 'Review partner report' })
    expect(within(dialog).getByText('The event is complete.')).toBeInTheDocument()
    expect(within(dialog).getByRole('link', { name: 'event-proof.pdf' })).toHaveAttribute(
      'href',
      '/api/v1/marketing/partner-operations/reports/81/evidence/88/download',
    )
  })

  it('does not open a linked report for viewers without review permission', async () => {
    vi.spyOn(partnerPlacementApi, 'portfolio').mockResolvedValue(page([partner]))
    vi.spyOn(partnerPlacementApi, 'tasks').mockResolvedValue(page([task]))

    renderWithProviders(
      <MarketingPartnerWorkPortalPage />,
      { marketing_campaigns: ['list'] },
      '/marketing/partner-portal?task_id=41&report_id=81',
    )

    expect(await screen.findByText('Report link needs attention')).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('view this portal but not review reports')
    expect(screen.queryByRole('dialog', { name: 'Review partner report' })).not.toBeInTheDocument()
  })

  it('renders Realtor referrals as readable responsive partner cards', async () => {
    const user = userEvent.setup()
    vi.spyOn(partnerPlacementApi, 'placementChoices').mockResolvedValue({
      placement_types: [],
      ownerships: [],
      statuses: [],
      divisions: [],
      branches: [{ id: 2, name: 'Enugu', code: 'ENU' }],
      campaigns: [],
      expiry_window_days: 30,
    })
    vi.spyOn(partnerPlacementApi, 'portfolio').mockResolvedValue(page([partner]))
    vi.spyOn(partnerPlacementApi, 'referrals').mockImplementation(({ search }) =>
      Promise.resolve(page(search ? [] : [referral])),
    )
    vi.spyOn(partnerPlacementApi, 'commissions').mockResolvedValue(page([]))

    renderWithProviders(<MarketingRealtorNetworkPage />)

    const card = await screen.findByRole('heading', { name: 'Bisi Nwankwo' })
    expect(card.closest('article')).toHaveClass('rounded-2xl')
    expect(screen.getByText('Referred by')).toBeInTheDocument()
    expect(screen.getByText('Ada Partner')).toBeInTheDocument()
    expect(screen.getByText('Estimated value')).toBeInTheDocument()
    expect(screen.getByText('₦6,200,000')).toBeInTheDocument()
    expect(screen.getByText('bisi.nwankwo@example.test')).toBeInTheDocument()

    await user.type(screen.getByLabelText('Search referrals'), 'no matching referral')
    expect(await screen.findByText('No referrals found')).toBeInTheDocument()
  })

  it('keeps commission status in the card header and actions aligned at the lower right', async () => {
    const user = userEvent.setup()
    const pendingCommission: PartnerCommission = {
      id: 69,
      partner_id: partner.id,
      partner_name: 'QA Board Partner',
      partner_email: 'qa.board.partner@example.test',
      lead_id: null,
      lead_name: null,
      amount_basis: '666666.00',
      commission_rate: '6.00',
      commission_due: '40000.00',
      status: 'pending_verification',
      approved_by_name: null,
      approved_at: null,
      paid_at: null,
      payment_reference: '',
      note: '',
      events: [],
      created_at: '2026-12-09T10:00:00Z',
      updated_at: '2026-12-09T10:00:00Z',
    }
    vi.spyOn(partnerPlacementApi, 'placementChoices').mockResolvedValue({
      placement_types: [],
      ownerships: [],
      statuses: [],
      divisions: [],
      branches: [],
      campaigns: [],
      expiry_window_days: 30,
    })
    vi.spyOn(partnerPlacementApi, 'portfolio').mockResolvedValue(page([partner]))
    vi.spyOn(partnerPlacementApi, 'referrals').mockResolvedValue(page([]))
    vi.spyOn(partnerPlacementApi, 'commissions').mockResolvedValue(page([pendingCommission]))
    const decideCommission = vi
      .spyOn(partnerPlacementApi, 'decideCommission')
      .mockResolvedValue({ ...pendingCommission, status: 'approved' })

    renderWithProviders(<MarketingRealtorNetworkPage />)

    const heading = await screen.findByRole('heading', { name: 'QA Board Partner' })
    const card = heading.closest('article')!
    const header = heading.parentElement!.parentElement!
    expect(within(header).getByText('pending verification')).toBeInTheDocument()
    expect(card).toHaveClass('grid', 'gap-4')
    expect(card.querySelector('dl')).toHaveClass('min-[480px]:grid-cols-2')
    expect(within(card).getByText('₦666,666')).toBeInTheDocument()

    const rejectButton = within(card).getByRole('button', { name: 'Reject' })
    expect(rejectButton).toBeDisabled()
    await user.type(within(card).getByLabelText('Decision note for commission 69'), 'Verified')
    expect(rejectButton).toBeEnabled()
    await user.click(within(card).getByRole('button', { name: 'Approve' }))
    await waitFor(() => expect(decideCommission).toHaveBeenCalledWith(69, 'approve', 'Verified'))
  })

  it('requires confirmation before cancelling a task and renders safe activity timestamps', async () => {
    const user = userEvent.setup()
    const activeTask = {
      ...task,
      status: 'in_progress',
      report_count: 0,
      reports: [],
      history: [
        {
          id: 1,
          event_type: 'task_started',
          details: {},
          actor_name: 'Sam Staff',
          created_at: 'not-a-date',
        },
      ],
    } satisfies PartnerWorkTask
    vi.spyOn(partnerPlacementApi, 'portfolio').mockResolvedValue(page([partner]))
    vi.spyOn(partnerPlacementApi, 'tasks').mockResolvedValue(page([activeTask]))
    const updateTask = vi.spyOn(partnerPlacementApi, 'updateTask').mockResolvedValue({
      ...activeTask,
      status: 'cancelled',
    })

    renderWithProviders(<MarketingPartnerWorkPortalPage />)

    const taskHeading = await screen.findByRole('heading', { name: 'Open house outreach' })
    const taskCard = taskHeading.closest('article')!
    await user.click(within(taskCard).getByText(/Activity history/))
    expect(within(taskCard).getByText('Date not recorded')).toBeInTheDocument()
    expect(within(taskCard).getByText('Sam Staff')).toBeInTheDocument()

    await user.click(within(taskCard).getByRole('button', { name: 'Cancel task' }))
    const confirmation = screen.getByRole('dialog', { name: 'Cancel this partner task?' })
    expect(updateTask).not.toHaveBeenCalled()
    expect(
      within(confirmation).getByText(/activity history will remain recorded/i),
    ).toBeInTheDocument()

    await user.click(within(confirmation).getByRole('button', { name: 'Keep task' }))
    expect(
      screen.queryByRole('dialog', { name: 'Cancel this partner task?' }),
    ).not.toBeInTheDocument()
    expect(updateTask).not.toHaveBeenCalled()

    await user.click(within(taskCard).getByRole('button', { name: 'Cancel task' }))
    await user.click(
      within(screen.getByRole('dialog', { name: 'Cancel this partner task?' })).getByRole(
        'button',
        { name: 'Cancel task' },
      ),
    )
    await waitFor(() =>
      expect(updateTask).toHaveBeenCalledWith(activeTask.id, { status: 'cancelled' }),
    )
    expect(await screen.findByText('Task cancelled')).toBeInTheDocument()
  })

  it('keeps the cancel confirmation open and explains failures so the action can be retried', async () => {
    const user = userEvent.setup()
    const activeTask = { ...task, status: 'assigned', reports: [], report_count: 0 }
    vi.spyOn(partnerPlacementApi, 'portfolio').mockResolvedValue(page([partner]))
    vi.spyOn(partnerPlacementApi, 'tasks').mockResolvedValue(page([activeTask]))
    vi.spyOn(partnerPlacementApi, 'updateTask').mockRejectedValue(new Error('Network unavailable'))

    renderWithProviders(<MarketingPartnerWorkPortalPage />)

    const taskHeading = await screen.findByRole('heading', { name: 'Open house outreach' })
    const taskCard = taskHeading.closest('article')!
    await user.click(within(taskCard).getByRole('button', { name: 'Cancel task' }))
    const confirmation = screen.getByRole('dialog', { name: 'Cancel this partner task?' })
    await user.click(within(confirmation).getByRole('button', { name: 'Cancel task' }))

    expect(await within(confirmation).findByRole('alert')).toHaveTextContent('Network unavailable')
    expect(screen.getByRole('dialog', { name: 'Cancel this partner task?' })).toBeInTheDocument()
  })

  it('requires requested metrics before a partner can submit, then sends the report', async () => {
    const user = userEvent.setup()
    const assignedTask = {
      ...task,
      status: 'assigned',
      reports: [],
      report_count: 0,
    } satisfies PartnerWorkTask
    const listTasks = vi
      .spyOn(partnerPlacementApi, 'partnerTasks')
      .mockResolvedValue(page([assignedTask]))
    const submitReport = vi
      .spyOn(partnerPlacementApi, 'submitPartnerReport')
      .mockResolvedValue(report)
    vi.spyOn(partnerPlacementApi, 'startPartnerTask').mockResolvedValue({
      ...assignedTask,
      status: 'in_progress',
    })

    renderWithProviders(<PartnerMarketingWork partnerId={partner.id} />)

    expect(await screen.findByText('Open house outreach')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Submit report' }))
    const dialog = screen.getByRole('dialog', { name: 'Submit task report' })
    const send = within(dialog).getByRole('button', { name: 'Send report' })
    expect(send).toBeDisabled()
    await user.type(within(dialog).getByLabelText('Progress update'), 'Completed the open house.')
    await user.type(within(dialog).getByLabelText(/Reach/), '0')
    await user.type(within(dialog).getByLabelText(/Leads generated/), '0')
    expect(send).toBeEnabled()
    await user.click(send)

    await waitFor(() =>
      expect(submitReport).toHaveBeenCalledWith(assignedTask.id, {
        note: 'Completed the open house.',
        reach: 0,
        lead_count: 0,
        files: [],
      }),
    )
    expect(listTasks).toHaveBeenCalled()
  })

  it('blocks a partner report with more than five evidence files', async () => {
    const user = userEvent.setup()
    const assignedTask = {
      ...task,
      status: 'assigned',
      reports: [],
      report_count: 0,
    } satisfies PartnerWorkTask
    vi.spyOn(partnerPlacementApi, 'partnerTasks').mockResolvedValue(page([assignedTask]))
    const submitReport = vi
      .spyOn(partnerPlacementApi, 'submitPartnerReport')
      .mockResolvedValue(report)

    renderWithProviders(<PartnerMarketingWork partnerId={partner.id} />)
    await user.click(await screen.findByRole('button', { name: 'Submit report' }))
    const dialog = screen.getByRole('dialog', { name: 'Submit task report' })
    const fileInput = dialog.querySelector<HTMLInputElement>('input[type="file"]')
    expect(fileInput).not.toBeNull()
    await user.upload(
      fileInput!,
      Array.from({ length: 6 }, (_, index) => new File(['proof'], `report-${index}.pdf`)),
    )

    expect(within(dialog).getByRole('alert')).toHaveTextContent('Attach no more than 5 files.')
    expect(within(dialog).getByRole('button', { name: 'Send report' })).toBeDisabled()
    expect(submitReport).not.toHaveBeenCalled()
  })
})
