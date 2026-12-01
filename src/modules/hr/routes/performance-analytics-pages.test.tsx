import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
} from '@tanstack/react-router'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  performanceAnalyticsApi,
  type EmployeeEvaluation,
  type EmployeeEvaluationSummary,
} from '@/modules/hr/performance-analytics.api'
import {
  performanceAnalyticsQueryKeys,
  type PerformanceEmployeeChoice,
} from '@/modules/hr/performance-analytics.queries'
import {
  monthlyPerformanceScorecardsApi,
  type MonthlyPerformanceScorecard,
} from '@/modules/hr/monthly-performance-scorecards.api'
import { monthlyPerformanceScorecardKeys } from '@/modules/hr/monthly-performance-scorecards.queries'
import {
  validateEvaluationSearch,
  validateScorecardSearch,
} from '@/modules/hr/performance-analytics.search'
import { AUTH_SESSION_QUERY_KEY, type AuthenticatedSession } from '@/shared/auth/session'
import { ToastContext } from '@/shared/feedback/toast-context'

import { EmployeeEvaluationPage } from './employee-evaluation-page'
import { MonthlyScorecardPage } from './monthly-scorecard-page'
import { PerformanceEnginePage } from './performance-engine-page'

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

const employeeId = 42
const scorecard: MonthlyPerformanceScorecard = {
  cycle: { year: 2026, month: 10, close_date: '2026-10-31' },
  employee: {
    id: employeeId,
    name: 'Amaka Okafor',
    designation: 'Operations Associate',
    branch: 'Lagos',
  },
  status: 'published',
  overall_score: '87.65',
  blockers: [],
  components: {
    daily_work: {
      score: '21.25',
      maximum: '25.00',
      status: 'ready',
      submitted_reports: 18,
      expected_report_days: 20,
    },
    targets_kpis: { score: '36.00', maximum: '40.00', status: 'ready' },
    attendance: {
      score: '13.50',
      maximum: '15.00',
      status: 'ready',
      attended_days: 18,
      required_days: 20,
    },
    branch_contribution: { score: '4.00', maximum: '5.00', status: 'ready' },
    behaviour: { score: '12.90', maximum: '15.00', status: 'ready' },
  },
  review_requests: [],
}
const employeeChoice: PerformanceEmployeeChoice = {
  id: employeeId,
  employeeCode: 'EMP-042',
  fullName: 'Amaka Okafor',
  designation: 'Operations Associate',
  branchName: 'Lagos',
}
const savedEvaluation: EmployeeEvaluation = {
  id: 7,
  employeeId,
  evaluatorId: 19,
  month: 10,
  year: 2026,
  promotionRequired: false,
  trainingRequired: true,
  salaryIncrease: false,
  overallScore: 87.65,
  createdAt: '2026-10-30T10:00:00Z',
  updatedAt: '2026-10-30T10:00:00Z',
  managerComments: 'Strong delivery with a clear training focus.',
  employeeName: 'Amaka Okafor',
  employeeLevel: 'Operations Associate',
  attendanceScore: 90.25,
  taskDeliveryScore: 85,
  reportAccuracyScore: 88,
  trainingProgressScore: 95,
  brandContributionScore: 80,
  targetScore: 80,
  targetAchievement: 109.56,
  ranking: 2,
}
const summary: EmployeeEvaluationSummary = {
  id: savedEvaluation.id,
  employeeId,
  evaluatorId: 19,
  month: 10,
  year: 2026,
  promotionRequired: false,
  trainingRequired: true,
  salaryIncrease: false,
  overallScore: 87.65,
  createdAt: savedEvaluation.createdAt,
  updatedAt: savedEvaluation.updatedAt,
}

const baseSession: AuthenticatedSession = {
  user: {
    id: 9,
    email: 'reviewer@example.test',
    username: 'reviewer',
    first_name: 'HR',
    last_name: 'Reviewer',
    is_verified: true,
    created_at: '2026-01-01T00:00:00Z',
    role: null,
    permissions: {},
  },
  employee: {
    id: 19,
    user_id: 9,
    employee_id: 'EMP-019',
    username: 'reviewer',
    email: 'reviewer@example.test',
    first_name: 'HR',
    last_name: 'Reviewer',
  },
  roles: [],
  permissions: {},
}

type PagePath = '/hr/monthly-scorecard' | '/hr/employee-evaluation' | '/hr/performance-engine'

let queryClient: QueryClient
const showToast = vi.fn()

function renderPage(
  path: PagePath,
  url: string,
  permissions: AuthenticatedSession['permissions'],
  seed?: (client: QueryClient) => void,
) {
  queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false } },
  })
  queryClient.setQueryData(AUTH_SESSION_QUERY_KEY, { ...baseSession, permissions })
  seed?.(queryClient)

  const root = createRootRoute()
  const protectedRoute = createRoute({
    getParentRoute: () => root,
    id: '_protected',
    component: Outlet,
  })
  const route =
    path === '/hr/monthly-scorecard'
      ? createRoute({
          getParentRoute: () => protectedRoute,
          path,
          validateSearch: validateScorecardSearch,
          component: MonthlyScorecardPage,
        })
      : path === '/hr/employee-evaluation'
        ? createRoute({
            getParentRoute: () => protectedRoute,
            path,
            validateSearch: validateEvaluationSearch,
            component: EmployeeEvaluationPage,
          })
        : createRoute({
            getParentRoute: () => protectedRoute,
            path,
            validateSearch: validateScorecardSearch,
            component: PerformanceEnginePage,
          })
  const router = createRouter({
    routeTree: root.addChildren([protectedRoute.addChildren([route])]),
    history: createMemoryHistory({ initialEntries: [url] }),
  })
  render(
    <QueryClientProvider client={queryClient}>
      <ToastContext.Provider value={{ showToast, dismissToast: vi.fn() }}>
        <RouterProvider router={router} />
      </ToastContext.Provider>
    </QueryClientProvider>,
  )
}

function seedEvaluationSelection(client: QueryClient) {
  client.setQueryData(performanceAnalyticsQueryKeys.employeeChoices(9, 'EMP-019'), [employeeChoice])
  client.setQueryData(
    performanceAnalyticsQueryKeys.evaluations(9, 'EMP-019', employeeId, 10, 2026),
    [],
  )
}

beforeEach(() => showToast.mockReset())

afterEach(() => {
  queryClient?.clear()
  vi.restoreAllMocks()
})

describe('HR performance analytics pages', () => {
  it('renders a saved monthly scorecard and its measured breakdown', async () => {
    vi.spyOn(monthlyPerformanceScorecardsApi, 'mine').mockResolvedValue(scorecard)
    const permissions = { monthly_scorecards: ['view_own'] }
    renderPage(
      '/hr/monthly-scorecard',
      '/hr/monthly-scorecard?month=10&year=2026',
      permissions,
      (client) => client.setQueryData(monthlyPerformanceScorecardKeys.mine(2026, 10), scorecard),
    )

    expect(await screen.findByText('Score breakdown')).toBeVisible()
    expect(screen.getByText('87.65')).toBeVisible()
    expect(screen.getByText('Daily work reports')).toBeVisible()
    expect(screen.getByText('18 of 20 expected reports submitted')).toBeVisible()
  })

  it('shows an unpublished scorecard without exposing a generated draft', async () => {
    vi.spyOn(monthlyPerformanceScorecardsApi, 'mine').mockResolvedValue({
      cycle: { year: 2026, month: 11, close_date: null },
      employee: { id: employeeId },
      status: 'not_published',
      overall_score: null,
      components: {},
      blockers: [],
    })
    renderPage('/hr/monthly-scorecard', '/hr/monthly-scorecard?month=11&year=2026', {
      monthly_scorecards: ['view_own'],
    })

    expect(await screen.findByText('Your scorecard isn’t published yet')).toBeVisible()
    expect(screen.queryByText('Score breakdown')).not.toBeInTheDocument()
  })

  it('submits an employee review request for a published scorecard', async () => {
    const user = userEvent.setup()
    vi.spyOn(monthlyPerformanceScorecardsApi, 'mine').mockResolvedValue(scorecard)
    const requestReview = vi
      .spyOn(monthlyPerformanceScorecardsApi, 'requestReview')
      .mockResolvedValue({ id: 4, status: 'pending', created_at: '2026-11-01T10:00:00Z' })
    renderPage('/hr/monthly-scorecard', '/hr/monthly-scorecard?month=10&year=2026', {
      monthly_scorecards: ['view_own', 'request_review'],
    })

    await user.type(
      await screen.findByRole('textbox', { name: 'Ask HR to review this scorecard' }),
      'Please verify my approved leave dates.',
    )
    await user.click(screen.getByRole('button', { name: 'Request review' }))

    await waitFor(() =>
      expect(requestReview).toHaveBeenCalledWith(
        2026,
        10,
        'Please verify my approved leave dates.',
      ),
    )
    expect(showToast).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Review request sent' }),
    )
  })

  it('does not offer a second review request while one is pending', async () => {
    vi.spyOn(monthlyPerformanceScorecardsApi, 'mine').mockResolvedValue({
      ...scorecard,
      review_requests: [
        {
          id: 12,
          reason: 'Please check the attendance score.',
          status: 'pending',
          response: '',
          created_at: '2026-11-01T10:00:00Z',
          resolved_at: null,
        },
      ],
    })
    renderPage('/hr/monthly-scorecard', '/hr/monthly-scorecard?month=10&year=2026', {
      monthly_scorecards: ['view_own', 'request_review'],
    })

    expect(await screen.findByText('Please check the attendance score.')).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Request review' })).not.toBeInTheDocument()
  })

  it('creates an employee evaluation with the signed-in employee as evaluator', async () => {
    const create = vi.spyOn(performanceAnalyticsApi.evaluations, 'create').mockResolvedValue({
      ...savedEvaluation,
      id: 8,
      managerComments: 'Strong delivery and a clear next step.',
    })
    renderPage(
      '/hr/employee-evaluation',
      '/hr/employee-evaluation?month=10&year=2026&employee_id=42',
      { employees: ['list'], employee_evaluations: ['list', 'create'] },
      (client) => {
        seedEvaluationSelection(client)
        client.setQueryData(
          performanceAnalyticsQueryKeys.evaluations(9, 'EMP-019', employeeId, 10, 2026),
          [],
        )
      },
    )
    const user = userEvent.setup()
    expect(screen.queryByRole('textbox', { name: 'Manager’s comments' })).not.toBeInTheDocument()
    await user.click(await screen.findByRole('button', { name: 'Add assessment' }))
    await user.type(
      await screen.findByRole('textbox', { name: 'Manager’s comments' }),
      'Strong delivery and a clear next step.',
    )
    await user.click(screen.getByRole('button', { name: 'Submit evaluation' }))

    await waitFor(() =>
      expect(create).toHaveBeenCalledWith({
        employee_id: employeeId,
        evaluator_id: 19,
        month: 10,
        year: 2026,
        manager_comments: 'Strong delivery and a clear next step.',
        promotion_required: false,
        training_required: false,
        salary_increase: false,
      }),
    )
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(showToast).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Evaluation submitted' }),
    )
  })

  it('keeps evaluation input and shows a recoverable error when save fails', async () => {
    vi.spyOn(performanceAnalyticsApi.evaluations, 'create').mockRejectedValue(new Error('Offline'))
    renderPage(
      '/hr/employee-evaluation',
      '/hr/employee-evaluation?month=10&year=2026&employee_id=42',
      { employees: ['list'], employee_evaluations: ['list', 'create'] },
      (client) => {
        seedEvaluationSelection(client)
        client.setQueryData(
          performanceAnalyticsQueryKeys.evaluations(9, 'EMP-019', employeeId, 10, 2026),
          [],
        )
      },
    )
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: 'Add assessment' }))
    let comments = await screen.findByRole('textbox', { name: 'Manager’s comments' })
    await user.type(comments, 'Keep this draft after a connection issue.')
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('textbox', { name: 'Manager’s comments' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Add assessment' }))
    comments = await screen.findByRole('textbox', { name: 'Manager’s comments' })
    expect(comments).toHaveValue('Keep this draft after a connection issue.')
    await user.click(screen.getByRole('button', { name: 'Submit evaluation' }))

    expect(await screen.findByText('Evaluation was not saved')).toBeVisible()
    expect(screen.getByRole('dialog', { name: 'Manager assessment' })).toHaveAttribute('open')
    expect(comments).toHaveValue('Keep this draft after a connection issue.')
  })

  it('updates a saved evaluation', async () => {
    const update = vi.spyOn(performanceAnalyticsApi.evaluations, 'update').mockResolvedValue({
      ...savedEvaluation,
      managerComments: 'Updated manager notes for this period.',
    })
    renderPage(
      '/hr/employee-evaluation',
      '/hr/employee-evaluation?month=10&year=2026&employee_id=42',
      { employees: ['list'], employee_evaluations: ['list', 'view', 'update'] },
      (client) => {
        seedEvaluationSelection(client)
        client.setQueryData(
          performanceAnalyticsQueryKeys.evaluations(9, 'EMP-019', employeeId, 10, 2026),
          [summary],
        )
        client.setQueryData(
          performanceAnalyticsQueryKeys.evaluation(9, 'EMP-019', savedEvaluation.id),
          savedEvaluation,
        )
      },
    )
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: 'Edit assessment' }))
    const comments = await screen.findByRole('textbox', { name: 'Manager’s comments' })
    await user.clear(comments)
    await user.type(comments, 'Updated manager notes for this period.')
    await user.click(screen.getByRole('button', { name: 'Save changes' }))

    await waitFor(() =>
      expect(update).toHaveBeenCalledWith(savedEvaluation.id, {
        manager_comments: 'Updated manager notes for this period.',
        promotion_required: false,
        training_required: true,
        salary_increase: false,
      }),
    )
  })

  it('loads the monthly cycle and employee scorecard queue', async () => {
    vi.spyOn(monthlyPerformanceScorecardsApi, 'cycles').mockResolvedValue([
      {
        id: 1,
        year: 2026,
        month: 10,
        close_date: '2026-10-31',
        is_open: false,
        configured_by_id: 9,
        updated_at: '2026-11-01T10:00:00Z',
      },
    ])
    vi.spyOn(monthlyPerformanceScorecardsApi, 'list').mockResolvedValue({
      cycle: {
        id: 1,
        year: 2026,
        month: 10,
        close_date: '2026-10-31',
        is_open: false,
        configured_by_id: 9,
        updated_at: '2026-11-01T10:00:00Z',
      },
      count: 1,
      limit: 100,
      offset: 0,
      items: [{ ...scorecard, status: 'ready', blockers: [] }],
    })
    renderPage('/hr/performance-engine', '/hr/performance-engine?month=10&year=2026', {
      monthly_scorecards: ['list'],
    })
    expect(await screen.findByRole('heading', { name: 'Monthly performance' })).toBeVisible()
    expect(await screen.findByText('Amaka Okafor')).toBeVisible()
    expect(screen.getByText('Employee scorecards')).toBeVisible()
  })

  it('shows cycle setup guidance without requesting scorecards for an unconfigured month', async () => {
    vi.spyOn(monthlyPerformanceScorecardsApi, 'cycles').mockResolvedValue([])
    const list = vi.spyOn(monthlyPerformanceScorecardsApi, 'list')
    const reviewRequests = vi.spyOn(monthlyPerformanceScorecardsApi, 'reviewRequests')
    renderPage('/hr/performance-engine', '/hr/performance-engine?month=11&year=2026', {
      monthly_scorecards: ['list', 'configure_cycle', 'list_review_requests'],
    })

    expect(await screen.findByRole('heading', { name: 'No cycle configured' })).toBeVisible()
    expect(screen.getAllByRole('heading', { name: 'No cycle configured' })).toHaveLength(1)
    expect(screen.getByText(/Save a close date above to create this month’s cycle/)).toBeVisible()
    expect(
      screen.getByText('Review requests will appear after this monthly cycle is configured.'),
    ).toBeVisible()
    expect(list).not.toHaveBeenCalled()
    expect(reviewRequests).not.toHaveBeenCalled()
  })

  it('submits a peer review only when the backend marks the reviewer eligible', async () => {
    const user = userEvent.setup()
    vi.spyOn(monthlyPerformanceScorecardsApi, 'cycles').mockResolvedValue([
      {
        id: 1,
        year: 2026,
        month: 10,
        close_date: '2026-11-30',
        is_open: true,
        configured_by_id: 9,
        updated_at: '2026-11-01T10:00:00Z',
      },
    ])
    vi.spyOn(monthlyPerformanceScorecardsApi, 'list').mockResolvedValue({
      cycle: {
        id: 1,
        year: 2026,
        month: 10,
        close_date: '2026-11-30',
        is_open: true,
        configured_by_id: 9,
        updated_at: '2026-11-01T10:00:00Z',
      },
      count: 1,
      limit: 100,
      offset: 0,
      items: [{ ...scorecard, status: 'pending', viewer_review_types: ['peer'] }],
    })
    vi.spyOn(monthlyPerformanceScorecardsApi, 'employee').mockResolvedValue({
      ...scorecard,
      status: 'pending',
      viewer_review_types: ['peer'],
    })
    const submitReview = vi
      .spyOn(monthlyPerformanceScorecardsApi, 'submitRating')
      .mockResolvedValue({ id: 7, submitted_at: '2026-11-01T10:00:00Z' })
    renderPage('/hr/performance-engine', '/hr/performance-engine?month=10&year=2026', {
      monthly_scorecards: ['list', 'peer_review'],
    })

    await user.click(await screen.findByRole('button', { name: /Amaka Okafor/ }))
    await user.click(await screen.findByRole('button', { name: 'Submit review' }))

    await waitFor(() => expect(submitReview).toHaveBeenCalledWith(42, 2026, 10, 'peer', 3, ''))
    expect(showToast).toHaveBeenCalledWith(expect.objectContaining({ title: 'Scorecard updated' }))
  })
})
