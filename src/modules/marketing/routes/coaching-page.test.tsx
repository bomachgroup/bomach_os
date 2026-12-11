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
import { coachingApi } from '../features/coaching/coaching.api'
import { validateMarketingCoachingSearch } from '../features/coaching/coaching.search'
import { playbooksApi } from '../features/playbooks/playbooks.api'
import { MarketingCoachingPage } from './coaching-page'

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

function renderCoaching() {
  const session: AuthenticatedSession = {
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
    permissions: {
      marketing_campaigns: ['list', 'create', 'update'],
      revenue_execution: ['view'],
    },
  }
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false } },
  })
  queryClient.setQueryData(AUTH_SESSION_QUERY_KEY, session)
  const rootRoute = createRootRoute({ component: () => <Outlet /> })
  const protectedRoute = createRoute({
    getParentRoute: () => rootRoute,
    id: '_protected',
    component: () => <Outlet />,
  })
  const coachingRoute = createRoute({
    getParentRoute: () => protectedRoute,
    path: '/marketing/coaching',
    validateSearch: validateMarketingCoachingSearch,
    component: MarketingCoachingPage,
  })
  const router = createRouter({
    routeTree: rootRoute.addChildren([protectedRoute.addChildren([coachingRoute])]),
    history: createMemoryHistory({ initialEntries: ['/marketing/coaching'] }),
  })
  return render(
    createElement(
      QueryClientProvider,
      { client: queryClient },
      createElement(ToastProvider, null, createElement(RouterProvider, { router })) as ReactNode,
    ),
  )
}

describe('MarketingCoachingPage form validation', () => {
  beforeEach(() => {
    vi.spyOn(coachingApi, 'sessions').mockResolvedValue([])
    vi.spyOn(coachingApi, 'kpis').mockResolvedValue({
      weekly_1on1_coverage_pct: 0,
      call_reviews_count: 0,
      roleplay_completion_pct: 0,
      certified_playbooks_count: 0,
      team_members_at_skill_benchmark: 0,
      active_employee_count: 0,
    })
    vi.spyOn(coachingApi, 'skills').mockResolvedValue([])
    vi.spyOn(coachingApi, 'drills').mockResolvedValue([])
    vi.spyOn(coachingApi, 'staff').mockResolvedValue([
      { id: 31, full_name: 'Ada Mensah', designation: 'Sales Advisor', branch_name: 'Enugu' },
    ])
    vi.spyOn(playbooksApi, 'list').mockResolvedValue({ count: 0, playbooks: [] })
  })

  afterEach(() => vi.restoreAllMocks())

  it('shows missing score fields beside their controls', async () => {
    const user = userEvent.setup()
    renderCoaching()

    await user.click(await screen.findByRole('tab', { name: 'Skill matrix' }))
    await user.click(await screen.findByRole('button', { name: 'Record skill score' }))
    const dialog = screen.getByRole('dialog', { name: 'Record skill score' })
    await user.click(within(dialog).getByRole('button', { name: 'Save score' }))

    expect(await within(dialog).findByText('Choose a team member.')).toBeInTheDocument()
    expect(within(dialog).getByRole('combobox', { name: 'Team member' })).toBeInvalid()
    expect(within(dialog).getByText('Enter a whole number from 0 to 100.')).toBeInTheDocument()
    expect(within(dialog).getByRole('spinbutton', { name: 'Score' })).toBeInvalid()
  })

  it('shows missing role-play drill title beside its control', async () => {
    const user = userEvent.setup()
    renderCoaching()

    await user.click(await screen.findByRole('tab', { name: 'Role-play drills' }))
    await user.click(await screen.findByRole('button', { name: 'Add role-play drill' }))
    const dialog = screen.getByRole('dialog', { name: 'Add role-play drill' })
    await user.click(within(dialog).getByRole('button', { name: 'Add drill' }))

    expect(
      await within(dialog).findByText('Enter a title for the role-play drill.'),
    ).toBeInTheDocument()
    expect(within(dialog).getByRole('textbox', { name: 'Drill title' })).toBeInvalid()
  })

  it('confirms before attempting a session update and reports a failure in the dialog', async () => {
    const user = userEvent.setup()
    vi.mocked(coachingApi.sessions).mockResolvedValue([
      {
        id: 52,
        employee_id: 31,
        employee_name: 'Ada Mensah',
        session_type: 'one_on_one',
        session_type_display: 'One-on-one',
        focus: 'Review customer follow-up commitments',
        scheduled_at: '2026-12-11T10:00:00Z',
        status: 'scheduled',
        status_display: 'Scheduled',
        notes: '',
        created_at: '2026-12-10T09:00:00Z',
        updated_at: '2026-12-10T09:00:00Z',
      },
    ])
    vi.spyOn(coachingApi, 'updateSession').mockRejectedValue(new Error('Synthetic update failure'))
    renderCoaching()

    const article = await screen.findByRole('article')
    await user.click(within(article).getByRole('button', { name: 'Mark complete' }))

    const confirmation = await screen.findByRole('dialog', {
      name: 'Complete this coaching session?',
    })
    expect(coachingApi.updateSession).not.toHaveBeenCalled()
    await user.click(within(confirmation).getByRole('button', { name: 'Confirm completion' }))

    expect(coachingApi.updateSession).toHaveBeenCalledWith(52, { status: 'completed' })
    expect(
      await within(confirmation).findByText('Session could not be updated'),
    ).toBeInTheDocument()
    expect(within(confirmation).getByRole('alert')).toHaveTextContent(
      'An unexpected problem occurred. Please try again.',
    )
    expect(screen.queryByText('Action needs attention')).not.toBeInTheDocument()
  })

  it('requires confirmation before cancelling a scheduled session', async () => {
    const user = userEvent.setup()
    const update = vi.spyOn(coachingApi, 'updateSession').mockResolvedValue({
      id: 52,
      employee_id: 31,
      employee_name: 'Ada Mensah',
      session_type: 'one_on_one',
      session_type_display: 'One-on-one',
      focus: 'Review customer follow-up commitments',
      scheduled_at: '2026-12-11T10:00:00Z',
      status: 'cancelled',
      status_display: 'Cancelled',
      notes: '',
      created_at: '2026-12-10T09:00:00Z',
      updated_at: '2026-12-10T09:00:00Z',
    })
    vi.mocked(coachingApi.sessions).mockResolvedValue([
      {
        id: 52,
        employee_id: 31,
        employee_name: 'Ada Mensah',
        session_type: 'one_on_one',
        session_type_display: 'One-on-one',
        focus: 'Review customer follow-up commitments',
        scheduled_at: '2026-12-11T10:00:00Z',
        status: 'scheduled',
        status_display: 'Scheduled',
        notes: '',
        created_at: '2026-12-10T09:00:00Z',
        updated_at: '2026-12-10T09:00:00Z',
      },
    ])
    renderCoaching()

    const article = await screen.findByRole('article')
    await user.click(within(article).getByRole('button', { name: 'Cancel' }))
    const confirmation = await screen.findByRole('dialog', {
      name: 'Cancel this coaching session?',
    })
    expect(update).not.toHaveBeenCalled()
    await user.click(within(confirmation).getByRole('button', { name: 'Cancel session' }))
    await waitFor(() => expect(update).toHaveBeenCalledWith(52, { status: 'cancelled' }))
  })

  it('switches coaching tabs and loads active sales materials only on that tab', async () => {
    const user = userEvent.setup()
    vi.spyOn(playbooksApi, 'list').mockResolvedValue({
      count: 1,
      playbooks: [
        {
          id: 18,
          title: 'Buyer discovery guide',
          division: 'real_estate',
          division_display: 'Real Estate',
          stage: 'discovery',
          stage_display: 'Discovery',
          persona: 'individual_buyer',
          persona_display: 'Individual buyer',
          objective: 'Understand buyer goals.',
          opening_script: '',
          questions: [],
          proof_to_use: '',
          primary_cta: '',
          exit_criteria: '',
          status: 'active',
          branch_id: null,
          branch_name: null,
          created_by_id: 7,
          sort_order: 1,
          created_at: '2026-12-01T00:00:00Z',
          updated_at: '2026-12-01T00:00:00Z',
        },
      ],
    })
    renderCoaching()

    expect(await screen.findByRole('tab', { name: 'Coaching sessions' })).toHaveAttribute(
      'aria-selected',
      'true',
    )
    await user.click(screen.getByRole('tab', { name: 'Sales materials' }))
    expect(await screen.findByText('Buyer discovery guide')).toBeInTheDocument()
    expect(playbooksApi.list).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'active' }),
      expect.anything(),
    )
    expect(screen.queryByRole('tabpanel', { name: /coaching sessions/i })).not.toBeInTheDocument()
    await user.click(screen.getByRole('tab', { name: 'Skill matrix' }))
    expect(await screen.findByText('No skill scores recorded')).toBeInTheDocument()
    await user.click(screen.getByRole('tab', { name: 'Role-play drills' }))
    expect(await screen.findByText('No active role-play drills')).toBeInTheDocument()
  })
})
