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
  monthlyPerformanceScorecardsApi,
  type MonthlyPerformanceScorecard,
} from '@/modules/hr/monthly-performance-scorecards.api'
import { marketingLeadsApi } from '../features/leads/leads.api'
import { marketingPipelineApi, type LeadDetailDto } from '../features/pipeline/pipeline.api'
import { validateLeadDetailSearch } from '../features/leads/lead-navigation'
import {
  marketingOverviewApi,
  type RevenueCommandCenterDto,
} from '../features/overview/overview.api'
import { commandCenterPeriodRange } from '../features/overview/overview.search'
import { MarketingCommandCenterPage } from './command-center-page'
import { MarketingLeadDetailPage } from './lead-detail-page'

const now = new Date()
const currentYear = now.getFullYear()
const currentMonth = now.getMonth() + 1
const needsDialogShim = typeof HTMLDialogElement.prototype.showModal !== 'function'

function installDialogShim() {
  if (!needsDialogShim) return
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
}

function session(permissions: Record<string, string[]>): AuthenticatedSession {
  return {
    user: {
      id: 7,
      email: 'staff@example.com',
      username: 'staff',
      first_name: 'Sam',
      last_name: 'Staff',
      is_verified: true,
      created_at: '2026-01-01T00:00:00Z',
      role: null,
      permissions: {},
    },
    employee: {
      id: 23,
      user_id: 7,
      employee_id: 'EMP-007',
      username: 'staff',
      email: 'staff@example.com',
      first_name: 'Sam',
      last_name: 'Staff',
    },
    roles: [],
    permissions,
  }
}

const commandCenter: RevenueCommandCenterDto = {
  date: '2026-12-03',
  period: { start: '2026-09-05', end: '2026-12-03' },
  hero: {
    commercial_health_score: 82,
    status: 'on_track',
    ninety_day_target: '90000000',
    weighted_forecast: '75000000',
    primary_constraint: 'Qualified pipeline',
    executive_review: 'Every Friday · 4 PM',
  },
  kpi_cards: [
    {
      key: 'revenue_closed',
      label: 'Revenue closed',
      value: '12000000',
      display_value: '₦12,000,000',
      foot: 'Target pace',
    },
    {
      key: 'qualified_pipeline',
      label: 'Qualified pipeline',
      value: 4,
      display_value: '4',
      foot: 'Deals with verified need and timing',
    },
    {
      key: 'follow_up_compliance',
      label: 'Follow-up compliance',
      value: 100,
      display_value: '100%',
      foot: '0 SLA breaches require action',
    },
  ],
  priorities: [
    {
      id: 15,
      title: 'Call priority leads',
      meta: 'Follow up today',
      severity: 'high',
      done: false,
    },
  ],
  funnel: [
    {
      stage: 'awareness',
      name: 'Awareness',
      number: 7,
      rate_label: 'Reach',
      drop_label: 'Top of funnel',
    },
    {
      stage: 'discovery',
      name: 'Discovery',
      number: 7,
      rate_label: 'Leads',
      drop_label: 'Lead capture',
    },
    {
      stage: 'evaluation',
      name: 'Evaluation',
      number: 4,
      rate_label: 'Qualified',
      drop_label: 'Qualified',
    },
    { stage: 'intent', name: 'Intent', number: 2, rate_label: 'Meetings', drop_label: 'Intent' },
    { stage: 'purchase', name: 'Purchase', number: 1, rate_label: 'Won', drop_label: 'Purchase' },
    {
      stage: 'loyalty',
      name: 'Loyalty',
      number: 0,
      rate_label: 'Repeat/referral',
      drop_label: 'Not tracked',
    },
  ],
  executive_risks: [
    {
      key: 'forecast_gap',
      title: '₦15,000,000 forecast gap',
      copy: 'Current weighted pipeline is below the 90-day revenue target.',
      route: 'forecast',
      severity: 'red',
    },
    {
      key: 'overdue_lead_leakage',
      title: 'Overdue lead leakage',
      copy: '2 active leads are outside follow-up expectation.',
      route: 'lead-control',
      severity: 'red',
    },
    {
      key: 'coaching_deficit',
      title: 'Coaching deficit',
      copy: 'Static guidance row.',
      route: 'coaching',
      severity: 'yellow',
    },
  ],
  team_snapshot: [],
  management_rhythm: [],
  diagnosis: [],
}

const scorecard: MonthlyPerformanceScorecard = {
  cycle: { year: currentYear, month: currentMonth, close_date: null },
  employee: { id: 23, name: 'Sam Staff', designation: 'Coordinator', branch: 'Enugu' },
  status: 'published',
  overall_score: '87.50',
  components: {},
  blockers: [],
}

const queuedLead = {
  lead_id: 42,
  full_name: 'Synthetic queue lead',
  source: 'Website',
  division: 'Real Estate',
  score: 68,
  priority: 'warm',
  sla_status: 'due_now',
  first_response_due_at: null,
  assigned_to_name: null,
  recommended_action: 'Call today',
}

const leadDetail: LeadDetailDto = {
  lead: {
    id: 42,
    full_name: 'Synthetic queue lead',
    phone: '',
    email: '',
    location: '',
    division: 'real_estate',
    division_label: 'Real Estate',
    source: 'website',
    source_label: 'Website',
    campaign_id: null,
    campaign_name: null,
    referral_partner_id: null,
    referral_partner_name: null,
    branch_id: null,
    branch_name: null,
    assigned_to_id: null,
    assigned_to_name: null,
    budget_range: '',
    estimated_value: '0',
    notes: '',
    tags: [],
    status: 'new',
    status_label: 'New',
    score: 68,
    priority: 'warm',
    sla_status: 'due_now',
    is_sla_breached: false,
    is_stale: false,
    first_contact_at: null,
    last_contact_at: null,
    first_response_due_at: null,
    first_response_at: null,
    next_follow_up_at: null,
    next_action: 'Call today',
    created_at: '2026-12-03T09:00:00Z',
    updated_at: '2026-12-03T09:00:00Z',
  },
  activity_timeline: [],
}

function renderPage(permissions: Record<string, string[]>) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false } },
  })
  queryClient.setQueryData(AUTH_SESSION_QUERY_KEY, session(permissions))

  const rootRoute = createRootRoute({ component: Outlet })
  const protectedLayoutRoute = createRoute({
    getParentRoute: () => rootRoute,
    id: '_protected',
    component: Outlet,
  })
  const dashboardRoute = createRoute({
    getParentRoute: () => protectedLayoutRoute,
    path: '/marketing/dashboard',
    component: MarketingCommandCenterPage,
  })
  const leadDetailRoute = createRoute({
    getParentRoute: () => protectedLayoutRoute,
    path: '/marketing/leads-detail',
    validateSearch: validateLeadDetailSearch,
    component: MarketingLeadDetailPage,
  })
  const pipelineRoute = createRoute({
    getParentRoute: () => protectedLayoutRoute,
    path: '/marketing/pipeline',
    component: () => createElement('h1', null, 'Pipeline route'),
  })
  const scorecardRoute = createRoute({
    getParentRoute: () => protectedLayoutRoute,
    path: '/hr/monthly-scorecard',
    component: () => createElement('h1', null, 'My Scorecard route'),
  })
  const router = createRouter({
    routeTree: rootRoute.addChildren([
      protectedLayoutRoute.addChildren([
        dashboardRoute,
        leadDetailRoute,
        pipelineRoute,
        scorecardRoute,
      ]),
    ]),
    history: createMemoryHistory({ initialEntries: ['/marketing/dashboard'] }),
  })

  const result = render(
    createElement(
      QueryClientProvider,
      { client: queryClient },
      createElement(ToastProvider, null, createElement(RouterProvider, { router })),
    ) as ReactNode,
  )
  return { ...result, queryClient, router }
}

describe('Marketing Command centre', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    installDialogShim()
    vi.spyOn(marketingOverviewApi, 'commandCenter').mockResolvedValue(commandCenter)
    vi.spyOn(marketingOverviewApi, 'speedToLeadQueue').mockResolvedValue([])
    vi.spyOn(marketingOverviewApi, 'activityScorecard').mockResolvedValue([
      {
        role: 'Sales consultant',
        daily_standard: 'Complete actions and log activity',
        actual: '2 activities · 1/2 actions · 1/1 SLA',
        score: 75,
        manager_focus: 'Close open actions',
      },
    ])
    vi.spyOn(marketingOverviewApi, 'completeAction').mockResolvedValue({})
    vi.spyOn(marketingOverviewApi, 'reopenAction').mockResolvedValue({})
    vi.spyOn(monthlyPerformanceScorecardsApi, 'mine').mockResolvedValue(scorecard)
    vi.spyOn(marketingPipelineApi, 'detail').mockResolvedValue(leadDetail)
    vi.spyOn(marketingLeadsApi, 'createActivity').mockResolvedValue({})
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('shows current revenue data and labels estimates and qualified counts accurately', async () => {
    renderPage({ revenue_execution: ['view'] })

    expect(
      await screen.findByRole('region', { name: 'Commercial health overview' }),
    ).toBeInTheDocument()
    expect(screen.getByText('Won-lead value (estimate)')).toBeInTheDocument()
    expect(screen.getByText('Qualified leads')).toBeInTheDocument()
    expect(
      screen.getByText('Estimated value of won leads; payments received are not included.'),
    ).toBeInTheDocument()
    expect(
      screen.getByText('Qualified, proposal, negotiation, or won leads in this period.'),
    ).toBeInTheDocument()
    expect(screen.getByText('Leads captured')).toBeInTheDocument()
    expect(screen.queryByText('Awareness')).not.toBeInTheDocument()
    expect(screen.queryByText('Loyalty')).not.toBeInTheDocument()
    expect(screen.queryByText('Coaching deficit')).not.toBeInTheDocument()
    expect(screen.queryByText(/outside this view/i)).not.toBeInTheDocument()
    expect(marketingOverviewApi.commandCenter).toHaveBeenCalledTimes(1)
    expect(marketingOverviewApi.speedToLeadQueue).toHaveBeenCalledTimes(1)
    expect(marketingOverviewApi.activityScorecard).toHaveBeenCalledTimes(1)
    expect(monthlyPerformanceScorecardsApi.mine).not.toHaveBeenCalled()
  })

  it('keeps the canonical dashboard route when the reporting period changes', async () => {
    const user = userEvent.setup()
    const { router } = renderPage({ revenue_execution: ['view'] })

    await screen.findByRole('region', { name: 'Commercial health overview' })
    await user.click(screen.getByRole('combobox', { name: /Reporting period/ }))
    await user.click(await screen.findByRole('option', { name: 'Last 7 days' }))

    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/marketing/dashboard')
      expect(router.state.location.search).toMatchObject({ period: 'week' })
    })
    expect(marketingOverviewApi.commandCenter).toHaveBeenCalled()
    expect(vi.mocked(marketingOverviewApi.commandCenter).mock.calls.at(-1)?.[0]).toEqual(
      commandCenterPeriodRange('week'),
    )
  })

  it('explains when commercial health cannot be scored without a revenue target', async () => {
    vi.mocked(marketingOverviewApi.commandCenter).mockResolvedValue({
      ...commandCenter,
      hero: {
        ...commandCenter.hero,
        commercial_health_score: null,
        status: 'not_scored',
        ninety_day_target: null,
        primary_constraint: 'Revenue target not set',
      },
      executive_risks: commandCenter.executive_risks.filter((risk) => risk.key !== 'forecast_gap'),
    })

    renderPage({ revenue_execution: ['view'] })

    const overview = await screen.findByRole('region', {
      name: 'Commercial health overview',
    })
    expect(within(overview).getByText('Target needed')).toBeInTheDocument()
    expect(within(overview).getByText('No target set')).toBeInTheDocument()
    expect(
      within(overview).getByText('Set an active revenue target to calculate commercial health.'),
    ).toBeInTheDocument()
    expect(within(overview).getByText('Revenue target not set')).toBeInTheDocument()
    expect(screen.queryByText(/forecast gap/i)).not.toBeInTheDocument()
  })

  it('does not treat an empty lead set as failed follow-up compliance', async () => {
    vi.mocked(marketingOverviewApi.commandCenter).mockResolvedValue({
      ...commandCenter,
      kpi_cards: commandCenter.kpi_cards.map((card) =>
        card.key === 'follow_up_compliance'
          ? { ...card, value: null, display_value: '—', foot: 'No active leads to assess.' }
          : card,
      ),
    })

    renderPage({ revenue_execution: ['view'] })

    expect(await screen.findByText('Follow-up compliance')).toBeInTheDocument()
    expect(screen.getByText('No active leads to assess.')).toBeInTheDocument()
    expect(screen.queryByText('0%')).not.toBeInTheDocument()
  })

  it('loads only the personal scorecard when revenue access is missing', async () => {
    renderPage({ monthly_scorecards: ['view_own'] })

    const personal = await screen.findByRole('region', { name: 'Sam Staff' })
    expect(within(personal).getByText('87.5')).toBeInTheDocument()
    expect(
      within(personal).getByRole('link', { name: 'My Scorecard' }).getAttribute('href'),
    ).toContain('/hr/monthly-scorecard')
    expect(marketingOverviewApi.commandCenter).not.toHaveBeenCalled()
    expect(marketingOverviewApi.speedToLeadQueue).not.toHaveBeenCalled()
    expect(marketingOverviewApi.activityScorecard).not.toHaveBeenCalled()
    expect(monthlyPerformanceScorecardsApi.mine).toHaveBeenCalledWith(
      currentYear,
      currentMonth,
      expect.anything(),
    )
  })

  it('keeps successful panels visible when a sibling panel fails', async () => {
    vi.mocked(marketingOverviewApi.speedToLeadQueue).mockRejectedValue(
      new Error('Queue unavailable'),
    )
    renderPage({ revenue_execution: ['view'] })

    expect(
      await screen.findByRole('region', { name: 'Commercial health overview' }),
    ).toBeInTheDocument()
    await waitFor(() => expect(marketingOverviewApi.speedToLeadQueue).toHaveBeenCalled())
    const queue = screen.getByRole('region', { name: 'Speed-to-lead queue' })
    expect(await within(queue).findByRole('status')).toBeInTheDocument()
    expect(within(queue).getByRole('button', { name: 'Try again' })).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Daily activity by role' })).toBeInTheDocument()
  })

  it('completes a priority only with permission and refreshes affected panels', async () => {
    const user = userEvent.setup()
    vi.spyOn(marketingOverviewApi, 'commandCenter')
      .mockResolvedValueOnce(commandCenter)
      .mockResolvedValueOnce({
        ...commandCenter,
        priorities: [{ ...commandCenter.priorities[0], done: true }],
      })
    const { queryClient } = renderPage({ revenue_execution: ['view', 'complete'] })

    await screen.findByRole('button', { name: 'Complete Call priority leads' })
    await user.click(screen.getByRole('button', { name: 'Complete Call priority leads' }))

    await waitFor(() => expect(marketingOverviewApi.completeAction).toHaveBeenCalledWith(15))
    await waitFor(() => expect(marketingOverviewApi.commandCenter).toHaveBeenCalledTimes(2))
    expect(screen.getByText('Complete', { selector: 'span' })).toBeInTheDocument()
    expect(queryClient.getQueryCache().getAll().length).toBeGreaterThan(0)
  })

  it('opens a queued lead through the protected detail route and returns to the command centre', async () => {
    const user = userEvent.setup()
    vi.mocked(marketingOverviewApi.speedToLeadQueue).mockResolvedValue([queuedLead])
    renderPage({ revenue_execution: ['view'], leads: ['view'] })

    await user.click(await screen.findByRole('link', { name: /Synthetic queue lead/ }))

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Synthetic queue lead' }),
    ).toBeInTheDocument()
    expect(marketingPipelineApi.detail).toHaveBeenCalledWith(42, expect.anything())
    await user.click(screen.getByRole('link', { name: /Back to Command centre/ }))
    expect(await screen.findByRole('heading', { name: 'Command centre' })).toBeInTheDocument()
  })

  it('records a touchpoint through the activity dialog and validates a required note', async () => {
    const user = userEvent.setup()
    vi.mocked(marketingOverviewApi.speedToLeadQueue).mockResolvedValue([queuedLead])
    const { queryClient } = renderPage({
      revenue_execution: ['view'],
      leads: ['view', 'create'],
    })

    await user.click(await screen.findByRole('link', { name: /Synthetic queue lead/ }))
    const openButton = await screen.findByRole('button', { name: 'Record activity' })
    const activityRegion = screen.getByRole('region', { name: 'Activity timeline' })
    expect(activityRegion).toContainElement(openButton)
    expect(openButton).toHaveAttribute('aria-label', 'Record activity')
    expect(within(openButton).getByText('Record')).toHaveClass(
      'hidden min-[361px]:inline min-[480px]:hidden',
    )
    expect(within(openButton).getByText('Record activity')).toHaveClass('hidden min-[480px]:inline')
    await user.click(openButton)

    const dialog = screen.getByRole('dialog', { name: 'Record a touchpoint' })
    await user.click(within(dialog).getByRole('button', { name: 'Record activity' }))
    expect(
      await within(dialog).findByText('Enter a note about this interaction.'),
    ).toBeInTheDocument()
    expect(document.activeElement).toBe(
      within(dialog).getByRole('textbox', { name: 'Activity note' }),
    )

    await user.type(
      within(dialog).getByRole('textbox', { name: 'Activity note' }),
      'Called and agreed next steps.',
    )
    await user.click(within(dialog).getByRole('button', { name: 'Record activity' }))

    await waitFor(() =>
      expect(marketingLeadsApi.createActivity).toHaveBeenCalledWith(42, {
        activity_type: 'internal_note',
        outcome: '',
        note: 'Called and agreed next steps.',
        next_action: '',
        next_follow_up_at: null,
      }),
    )
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'Record a touchpoint' })).not.toBeInTheDocument(),
    )
    expect(await screen.findByText('Activity recorded')).toBeInTheDocument()
    expect(queryClient.getQueryCache().getAll().length).toBeGreaterThan(0)
  })

  it('keeps the activity dialog and draft open after a server rejection', async () => {
    const user = userEvent.setup()
    vi.mocked(marketingOverviewApi.speedToLeadQueue).mockResolvedValue([queuedLead])
    vi.mocked(marketingLeadsApi.createActivity).mockRejectedValueOnce(new Error('Try again later.'))
    renderPage({
      revenue_execution: ['view'],
      leads: ['view', 'create'],
    })

    await user.click(await screen.findByRole('link', { name: /Synthetic queue lead/ }))
    await user.click(await screen.findByRole('button', { name: 'Record activity' }))
    const dialog = screen.getByRole('dialog', { name: 'Record a touchpoint' })
    const note = within(dialog).getByRole('textbox', { name: 'Activity note' })
    await user.type(note, 'Keep this draft after a rejected save.')
    await user.click(within(dialog).getByRole('button', { name: 'Record activity' }))

    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'Your details are still here.',
    )
    expect(note).toHaveValue('Keep this draft after a rejected save.')
    expect(screen.getByRole('dialog', { name: 'Record a touchpoint' })).toBeInTheDocument()
  })
})
