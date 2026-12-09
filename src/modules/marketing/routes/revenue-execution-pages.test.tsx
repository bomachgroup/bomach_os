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

import { ApiError } from '@/shared/api/api-error'
import { AUTH_SESSION_QUERY_KEY, type AuthenticatedSession } from '@/shared/auth/session'
import { ToastProvider } from '@/shared/feedback/toast-provider'
import {
  revenueExecutionApi,
  type DailyAction,
  type DailyExecutionDay,
  type RevenueExecutionScope,
  type TurnaroundAction,
  type TurnaroundPlan,
  type TurnaroundPlanDetail,
} from '../features/revenue-execution/revenue-execution.api'
import {
  validateDailyExecutionSearch,
  validateTurnaroundSearch,
} from '../features/revenue-execution/revenue-execution.search'
import { MarketingDailyExecutionPage } from './daily-execution-page'
import { MarketingTurnaroundPage } from './turnaround-page'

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

const scope: RevenueExecutionScope = {
  scope: 'company',
  branches: [
    { id: 2, branch_name: 'Enugu', branch_id: 'ENU' },
    { id: 3, branch_name: 'Port Harcourt', branch_id: 'PHC' },
  ],
  default_branch_id: 2,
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

function dailyAction(
  id: number,
  title: string,
  status: 'open' | 'completed' = 'open',
): DailyAction {
  return {
    id,
    day_id: 19,
    template_id: id,
    turnaround_action_id: null,
    turnaround_action_title: null,
    turnaround_action_status: null,
    title,
    description: 'Keep the lead follow-up queue current.',
    owner_id: null,
    owner_name: null,
    severity: 'warning',
    status,
    due_at: null,
    completed_at: status === 'completed' ? '2026-12-07T10:00:00Z' : null,
    completed_by_id: status === 'completed' ? 7 : null,
    completed_by_name: status === 'completed' ? 'Sam Staff' : null,
    completion_note: '',
    sort_order: id,
  }
}

function dailyBoard(
  actions: DailyAction[] = [dailyAction(101, 'Review new enquiries')],
): DailyExecutionDay {
  return {
    id: 19,
    date: '2026-12-07',
    branch_id: 2,
    branch_name: 'Enugu',
    opened_by_id: 7,
    opened_by_name: 'Sam Staff',
    opened_at: '2026-12-07T08:00:00Z',
    completion_pct: actions.length
      ? Math.round(
          (actions.filter((action) => action.status === 'completed').length * 100) / actions.length,
        )
      : 0,
    actions,
  }
}

const plan: TurnaroundPlan = {
  id: 55,
  name: 'Enugu revenue recovery',
  start_date: '2026-12-01',
  end_date: '2027-03-02',
  status: 'active',
  branch_id: 2,
  branch_name: 'Enugu',
  primary_owner_id: 23,
  primary_owner_name: 'Sam Staff',
  total_actions: 13,
  completed_actions: 0,
  open_actions: 13,
  completion_pct: 0,
  current_phase: 'stabilise',
  created_at: '2026-12-01T08:00:00Z',
  updated_at: '2026-12-01T08:00:00Z',
}

function turnaroundAction(
  id: number,
  phase: TurnaroundAction['phase'],
  title: string,
): TurnaroundAction {
  return {
    id,
    plan_id: plan.id,
    phase,
    phase_display:
      phase === 'stabilise' ? 'Stabilise' : phase === 'standardise' ? 'Standardise' : 'Scale',
    title,
    owner_text: '',
    owner_id: null,
    owner_name: null,
    week_start: id,
    week_end: id,
    week_label: `Week ${id}`,
    status: 'open',
    completed_at: null,
    completed_by_id: null,
    completed_by_name: null,
    completion_note: '',
    sort_order: id,
  }
}

const roadmapActions = [
  ...Array.from({ length: 2 }, (_, index) =>
    turnaroundAction(index + 1, 'stabilise', `Stabilise action ${index + 1}`),
  ),
  ...Array.from({ length: 4 }, (_, index) =>
    turnaroundAction(index + 3, 'standardise', `Standardise action ${index + 1}`),
  ),
  ...Array.from({ length: 7 }, (_, index) =>
    turnaroundAction(index + 7, 'scale', `Scale action ${index + 1}`),
  ),
]

const detail: TurnaroundPlanDetail = {
  plan,
  kpis: [{ label: 'Weekly revenue target', value: '₦2,000,000', foot: 'Set for this plan.' }],
  roadmap: [
    {
      phase: 'stabilise',
      title: 'Stabilise phase',
      period: 'Weeks 1–2',
      total_actions: 2,
      completed_actions: 0,
      completion_pct: 0,
      actions: roadmapActions.slice(0, 2),
    },
    {
      phase: 'standardise',
      title: 'Standardise phase',
      period: 'Weeks 3–6',
      total_actions: 4,
      completed_actions: 0,
      completion_pct: 0,
      actions: roadmapActions.slice(2, 6),
    },
    {
      phase: 'scale',
      title: 'Scale phase',
      period: 'Weeks 7–13',
      total_actions: 7,
      completed_actions: 0,
      completion_pct: 0,
      actions: roadmapActions.slice(6),
    },
  ],
  performance_contracts: [
    {
      role: 'Branch lead',
      outcome_metrics: 'Maintain qualified pipeline.',
      minimum_operating_standard: 'Run weekly pipeline review.',
    },
  ],
  governance_rules: [{ sequence: 1, rule: 'Review progress every week.' }],
  evidence: [
    {
      source: 'Operating plan',
      title: 'Revenue recovery guide',
      description: 'Internal reference for the plan.',
      url: '',
    },
  ],
}

function renderPage(
  path: '/marketing/daily-execution' | '/marketing/turnaround',
  permissions: Record<string, string[]>,
) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false } },
  })
  queryClient.setQueryData(AUTH_SESSION_QUERY_KEY, session(permissions))
  const rootRoute = createRootRoute({ component: Outlet })
  const protectedRoute = createRoute({
    getParentRoute: () => rootRoute,
    id: '_protected',
    component: Outlet,
  })
  const dailyRoute = createRoute({
    getParentRoute: () => protectedRoute,
    path: '/marketing/daily-execution',
    validateSearch: validateDailyExecutionSearch,
    component: MarketingDailyExecutionPage,
  })
  const turnaroundRoute = createRoute({
    getParentRoute: () => protectedRoute,
    path: '/marketing/turnaround',
    validateSearch: validateTurnaroundSearch,
    component: MarketingTurnaroundPage,
  })
  const router = createRouter({
    routeTree: rootRoute.addChildren([protectedRoute.addChildren([dailyRoute, turnaroundRoute])]),
    history: createMemoryHistory({ initialEntries: [path] }),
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

describe('Revenue execution pages', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    vi.spyOn(revenueExecutionApi, 'scope').mockResolvedValue(scope)
    vi.spyOn(revenueExecutionApi, 'staffChoices').mockResolvedValue([
      { id: 23, name: 'Sam Staff', branch_id: 2, branch_name: 'Enugu', role_name: 'Branch lead' },
    ])
    vi.spyOn(revenueExecutionApi, 'templates').mockResolvedValue([])
    vi.spyOn(revenueExecutionApi, 'day').mockResolvedValue(dailyBoard())
    vi.spyOn(revenueExecutionApi, 'openDay').mockResolvedValue(dailyBoard())
    vi.spyOn(revenueExecutionApi, 'summary').mockResolvedValue({
      date: '2026-12-07',
      completion_pct: 0,
      total_actions: 1,
      completed_actions: 0,
      open_actions: 1,
      sla_breaches: 0,
      hot_opportunities: 2,
      next_actions_due: 1,
    })
    vi.spyOn(revenueExecutionApi, 'monthlySummary').mockResolvedValue({
      month: '2026-12',
      total_days: 3,
      fully_completed_days: 1,
      average_completion_pct: 66.7,
      open_actions: 4,
      completed_actions: 8,
    })
    vi.spyOn(revenueExecutionApi, 'speedToLead').mockResolvedValue([])
    vi.spyOn(revenueExecutionApi, 'activityScorecard').mockResolvedValue([])
    vi.spyOn(revenueExecutionApi, 'plans').mockResolvedValue([plan])
    vi.spyOn(revenueExecutionApi, 'plan').mockResolvedValue(detail)
    vi.spyOn(revenueExecutionApi, 'activePlan').mockResolvedValue(detail)
    vi.spyOn(revenueExecutionApi, 'createPlan').mockResolvedValue({
      ...plan,
      id: 56,
      name: 'New recovery plan',
      status: 'draft',
    })
    vi.spyOn(revenueExecutionApi, 'activatePlan').mockResolvedValue({ ...plan, status: 'active' })
    vi.spyOn(revenueExecutionApi, 'closePlan').mockResolvedValue({ ...plan, status: 'closed' })
    vi.spyOn(revenueExecutionApi, 'updateDailyAction').mockResolvedValue(
      dailyAction(101, 'Review new enquiries'),
    )
    vi.spyOn(revenueExecutionApi, 'completeDailyAction').mockResolvedValue(
      dailyAction(101, 'Review new enquiries', 'completed'),
    )
    vi.spyOn(revenueExecutionApi, 'reopenDailyAction').mockResolvedValue(
      dailyAction(101, 'Review new enquiries'),
    )
    vi.spyOn(revenueExecutionApi, 'dailyActionHistory').mockResolvedValue([])
    vi.spyOn(revenueExecutionApi, 'updateTurnaroundAction').mockResolvedValue(roadmapActions[0]!)
    vi.spyOn(revenueExecutionApi, 'completeTurnaroundAction').mockResolvedValue({
      ...roadmapActions[0]!,
      status: 'completed',
    })
    vi.spyOn(revenueExecutionApi, 'reopenTurnaroundAction').mockResolvedValue(roadmapActions[0]!)
    vi.spyOn(revenueExecutionApi, 'turnaroundActionHistory').mockResolvedValue([])
  })

  afterEach(() => vi.restoreAllMocks())

  it('opens the default branch board, supports completion, and records a note', async () => {
    const user = userEvent.setup()
    renderPage('/marketing/daily-execution', { revenue_execution: ['view', 'list', 'complete'] })

    expect(await screen.findByRole('heading', { name: 'Review new enquiries' })).toBeInTheDocument()
    expect(revenueExecutionApi.day).toHaveBeenCalledWith(expect.any(String), 2, expect.anything())
    expect(screen.getAllByText('Enugu').length).toBeGreaterThan(0)
    await user.click(screen.getByRole('button', { name: 'Complete' }))
    const dialog = await screen.findByRole('dialog', { name: 'Complete daily action' })
    await user.type(
      within(dialog).getByRole('textbox', { name: 'Note (optional)' }),
      'Called all new enquiries.',
    )
    await user.click(within(dialog).getByRole('button', { name: 'Mark complete' }))
    await waitFor(() =>
      expect(revenueExecutionApi.completeDailyAction).toHaveBeenCalledWith(
        101,
        'Called all new enquiries.',
      ),
    )
  })

  it('lets keyboard users reach and open daily action completion', async () => {
    const user = userEvent.setup()
    renderPage('/marketing/daily-execution', { revenue_execution: ['view', 'list', 'complete'] })

    const completeButton = await screen.findByRole('button', { name: 'Complete' })
    for (let attempt = 0; attempt < 20 && document.activeElement !== completeButton; attempt += 1) {
      await user.tab()
    }

    expect(document.activeElement).toBe(completeButton)
    await user.keyboard('{Enter}')
    expect(await screen.findByRole('dialog', { name: 'Complete daily action' })).toBeInTheDocument()
  })

  it('lets multi-branch staff switch only among authorized branch boards', async () => {
    const user = userEvent.setup()
    vi.spyOn(revenueExecutionApi, 'scope').mockResolvedValue({
      ...scope,
      scope: 'branches',
      default_branch_id: 2,
    })
    renderPage('/marketing/daily-execution', {
      revenue_execution: ['view', 'list'],
    })

    expect(await screen.findByRole('heading', { name: 'Review new enquiries' })).toBeInTheDocument()
    expect(revenueExecutionApi.day).toHaveBeenCalledWith(expect.any(String), 2, expect.anything())
    await user.click(screen.getByRole('combobox', { name: 'Board scope' }))
    const portHarcourtOption = await screen.findByRole('option', { name: /Port Harcourt/ })
    expect(portHarcourtOption).toBeInTheDocument()
    expect(screen.queryByRole('option', { name: 'Company scope' })).not.toBeInTheDocument()
    await user.click(portHarcourtOption)
    await waitFor(() =>
      expect(revenueExecutionApi.day).toHaveBeenCalledWith(
        expect.any(String),
        3,
        expect.anything(),
      ),
    )
  })

  it('shows only the selected scope and can create a fixed 13-week plan', async () => {
    const user = userEvent.setup()
    renderPage('/marketing/turnaround', {
      revenue_execution: ['view', 'list', 'create'],
    })

    expect(
      await screen.findByRole('heading', { name: 'Enugu revenue recovery' }),
    ).toBeInTheDocument()
    expect(screen.getByText('13 of 13 actions')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Stabilise phase' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Standardise phase' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Scale phase' })).toBeInTheDocument()
    expect(revenueExecutionApi.plans).toHaveBeenCalledWith(2, expect.anything())

    await user.click(screen.getByRole('button', { name: 'Create turnaround plan' }))
    const dialog = await screen.findByRole('dialog', { name: 'Create 13-week plan' })
    await user.type(
      within(dialog).getByRole('textbox', { name: 'Plan name' }),
      'Branch recovery sprint',
    )
    await user.click(within(dialog).getByRole('button', { name: 'Create plan' }))
    await waitFor(() => expect(revenueExecutionApi.createPlan).toHaveBeenCalled())
    expect(revenueExecutionApi.createPlan).toHaveBeenCalledTimes(1)
    expect(revenueExecutionApi.createPlan).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'Branch recovery sprint',
        branch_id: 2,
        start_date: expect.any(String),
        primary_owner_id: null,
      }),
      expect.anything(),
    )
  })

  it('records roadmap completion and exposes retained history on demand', async () => {
    const user = userEvent.setup()
    renderPage('/marketing/turnaround', {
      revenue_execution: ['view', 'list', 'complete'],
    })

    expect(await screen.findByRole('heading', { name: 'Stabilise action 1' })).toBeInTheDocument()
    const actionCard = screen
      .getByRole('heading', { name: 'Stabilise action 1' })
      .closest('.rounded-control')
    expect(actionCard).toBeTruthy()
    await user.click(within(actionCard as HTMLElement).getByRole('button', { name: 'Complete' }))
    const dialog = await screen.findByRole('dialog', { name: 'Complete roadmap action' })
    await user.type(
      within(dialog).getByRole('textbox', { name: 'Note (optional)' }),
      'Reviewed the weekly conversion gap.',
    )
    await user.click(within(dialog).getByRole('button', { name: 'Mark complete' }))
    await waitFor(() =>
      expect(revenueExecutionApi.completeTurnaroundAction).toHaveBeenCalledWith(
        1,
        'Reviewed the weekly conversion gap.',
      ),
    )
    await user.click(within(actionCard as HTMLElement).getByRole('button', { name: 'History' }))
    expect(await screen.findByText('No completion changes recorded.')).toBeInTheDocument()
    expect(revenueExecutionApi.turnaroundActionHistory).toHaveBeenCalledWith(1, expect.anything())
  })

  it('uses the active-plan endpoint for view-only users without requesting plan lists', async () => {
    renderPage('/marketing/turnaround', { revenue_execution: ['view'] })

    expect(
      await screen.findByRole('heading', { name: 'Enugu revenue recovery' }),
    ).toBeInTheDocument()
    expect(revenueExecutionApi.activePlan).toHaveBeenCalledWith(2, expect.anything())
    expect(revenueExecutionApi.plans).not.toHaveBeenCalled()
    expect(screen.queryByRole('button', { name: 'Create turnaround plan' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Complete' })).not.toBeInTheDocument()
  })

  it('does not expose assignment or completion controls without write permissions', async () => {
    renderPage('/marketing/daily-execution', { revenue_execution: ['view'] })

    expect(await screen.findByRole('heading', { name: 'Review new enquiries' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Complete' })).not.toBeInTheDocument()
    expect(
      screen.getByRole('combobox', { name: 'Responsible staff for Review new enquiries' }),
    ).toBeDisabled()
  })

  it('shows a clear missing-board state to view-only staff without trying to create a board', async () => {
    vi.mocked(revenueExecutionApi.day).mockRejectedValueOnce(
      new ApiError('Board not found.', { status: 404 }),
    )
    renderPage('/marketing/daily-execution', { revenue_execution: ['view'] })

    expect(await screen.findByText('No board has been opened for this date')).toBeInTheDocument()
    expect(revenueExecutionApi.openDay).not.toHaveBeenCalled()
  })

  it('retries a failed daily-board request without losing the selected scope', async () => {
    const user = userEvent.setup()
    vi.mocked(revenueExecutionApi.day)
      .mockRejectedValueOnce(new Error('Temporary network failure'))
      .mockResolvedValueOnce(dailyBoard())
    renderPage('/marketing/daily-execution', { revenue_execution: ['view', 'list'] })

    expect(await screen.findByRole('button', { name: 'Try again' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('heading', { name: 'Review new enquiries' })).toBeInTheDocument()
    expect(revenueExecutionApi.day).toHaveBeenCalledTimes(2)
    expect(revenueExecutionApi.day).toHaveBeenLastCalledWith(
      expect.any(String),
      2,
      expect.anything(),
    )
  })

  it('links daily work only to an action in the selected active turnaround plan', async () => {
    const user = userEvent.setup()
    renderPage('/marketing/daily-execution', {
      revenue_execution: ['view', 'list', 'update'],
    })

    expect(await screen.findByRole('heading', { name: 'Review new enquiries' })).toBeInTheDocument()
    const linkSelect = screen.getByRole('combobox', {
      name: 'Turnaround action supported by Review new enquiries',
    })
    await user.click(linkSelect)
    await user.click(await screen.findByRole('option', { name: /Stabilise action 1/ }))

    await waitFor(() =>
      expect(revenueExecutionApi.updateDailyAction).toHaveBeenCalledWith(101, {
        turnaround_action_id: 1,
      }),
    )
  })

  it('keeps a completion note in the dialog when saving fails so the user can retry', async () => {
    const user = userEvent.setup()
    vi.mocked(revenueExecutionApi.completeDailyAction).mockRejectedValueOnce(
      new Error('Temporary network failure'),
    )
    renderPage('/marketing/daily-execution', {
      revenue_execution: ['view', 'complete'],
    })

    expect(await screen.findByRole('heading', { name: 'Review new enquiries' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Complete' }))
    const dialog = await screen.findByRole('dialog', { name: 'Complete daily action' })
    const note = within(dialog).getByRole('textbox', { name: 'Note (optional)' })
    await user.type(note, 'Verified the follow-up queue.')
    await user.click(within(dialog).getByRole('button', { name: 'Mark complete' }))

    expect(await within(dialog).findByRole('alert')).toHaveTextContent('The update was not saved')
    expect(note).toHaveValue('Verified the follow-up queue.')
    await user.click(within(dialog).getByRole('button', { name: 'Mark complete' }))
    await waitFor(() => expect(revenueExecutionApi.completeDailyAction).toHaveBeenCalledTimes(2))
  })

  it('shows a proper empty state when a scope has no plans', async () => {
    vi.mocked(revenueExecutionApi.plans).mockResolvedValueOnce([])
    renderPage('/marketing/turnaround', { revenue_execution: ['view', 'list'] })

    expect(await screen.findByText('No turnaround plan in this scope')).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Stabilise action 1' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Create turnaround plan' })).not.toBeInTheDocument()
  })

  it('validates a short plan name before sending a create request', async () => {
    const user = userEvent.setup()
    renderPage('/marketing/turnaround', { revenue_execution: ['view', 'list', 'create'] })

    expect(
      await screen.findByRole('heading', { name: 'Enugu revenue recovery' }),
    ).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Create turnaround plan' }))
    const dialog = await screen.findByRole('dialog', { name: 'Create 13-week plan' })
    await user.type(within(dialog).getByRole('textbox', { name: 'Plan name' }), 'AB')
    await user.click(within(dialog).getByRole('button', { name: 'Create plan' }))

    expect(await within(dialog).findByRole('alert')).toHaveTextContent('at least 3 characters')
    expect(revenueExecutionApi.createPlan).not.toHaveBeenCalled()
  })

  it('closes the lifecycle confirmation after successfully activating a plan', async () => {
    const user = userEvent.setup()
    const draftPlan = { ...plan, status: 'draft' as const }
    vi.mocked(revenueExecutionApi.plans).mockResolvedValueOnce([draftPlan])
    vi.mocked(revenueExecutionApi.plan).mockResolvedValueOnce({ ...detail, plan: draftPlan })
    renderPage('/marketing/turnaround', { revenue_execution: ['view', 'list', 'update'] })

    expect(
      await screen.findByRole('heading', { name: 'Enugu revenue recovery' }),
    ).toBeInTheDocument()
    await user.click(await screen.findByRole('button', { name: 'Activate plan' }))
    const dialog = await screen.findByRole('dialog', { name: 'Activate this plan?' })
    await user.click(within(dialog).getByRole('button', { name: 'Activate plan' }))

    await waitFor(() => expect(revenueExecutionApi.activatePlan).toHaveBeenCalledWith(plan.id))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })
})
