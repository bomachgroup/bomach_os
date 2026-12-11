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
  marketingMeetingsApi,
  type MarketingMeeting,
  type MeetingsResponse,
} from '../features/meetings/meetings.api'
import { validateMarketingMeetingsSearch } from '../features/meetings/meetings.search'
import { MarketingMeetingsPage } from './marketing-meetings-page'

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
      email: 'organizer@example.test',
      username: 'organizer',
      first_name: 'Sam',
      last_name: 'Organizer',
      is_verified: true,
      created_at: '2026-12-01T00:00:00Z',
      role: null,
      permissions: {},
    },
    employee: {
      id: 23,
      user_id: 7,
      employee_id: 'EMP-007',
      username: 'organizer',
      email: 'organizer@example.test',
      first_name: 'Sam',
      last_name: 'Organizer',
    },
    roles: [],
    permissions,
  }
}

const meeting: MarketingMeeting = {
  id: 11,
  meeting_context_id: 21,
  meeting_id: 'MKT-2026-011',
  title: 'Enugu campaign review',
  agenda: 'Review channel performance and agree next steps.',
  meeting_date: '2026-12-15',
  meeting_time: '10:00',
  duration_minutes: 60,
  status: 'scheduled',
  location_type: 'virtual',
  location: '',
  organizer_id: 23,
  organizer_name: 'Sam Organizer',
  attendee_count: 1,
  attendees: [{ user_id: 7, full_name: 'Sam Organizer', email: 'organizer@example.test' }],
  notes: '',
  campaign_id: null,
  campaign_name: '',
  branch_id: 3,
  branch_name: 'Enugu',
  meeting_type: 'campaign_review',
  facilitator: '',
  recorder: '',
  expected_outcome: 'Agree the next campaign actions.',
  open_action_count: 0,
  decision_count: 0,
  actions: [],
  decisions: [],
  history: [
    {
      id: 32,
      event_type: 'updated',
      actor_name: 'Sam Organizer',
      details: { notes: 'Minutes checked.' },
      created_at: '2026-12-09T12:00:00Z',
      action_id: null,
    },
  ],
}

const meetingsResponse: MeetingsResponse = {
  kpis: {
    total_meetings: 1,
    upcoming_meetings: 1,
    completed_meetings: 0,
    open_action_items: 0,
    decisions_recorded: 0,
  },
  meetings: [meeting],
  open_actions: [],
  decision_register: [],
  branches: [{ id: 3, name: 'Enugu' }],
  campaigns: [],
  staff: [{ id: 23, employee_id: 23, name: 'Sam Organizer', branch_id: 3 }],
  meeting_types: [{ value: 'campaign_review', label: 'Campaign review' }],
  status_choices: [{ value: 'scheduled', label: 'Scheduled' }],
}

function renderMeetings(
  permissions: Record<string, string[]> = { meetings: ['view', 'create', 'update'] },
  initialEntry = '/marketing/marketing-meetings',
) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false } },
  })
  queryClient.setQueryData(AUTH_SESSION_QUERY_KEY, session(permissions))
  const rootRoute = createRootRoute({ component: () => <Outlet /> })
  const protectedRoute = createRoute({
    getParentRoute: () => rootRoute,
    id: '_protected',
    component: () => <Outlet />,
  })
  const meetingsRoute = createRoute({
    getParentRoute: () => protectedRoute,
    path: '/marketing/marketing-meetings',
    validateSearch: validateMarketingMeetingsSearch,
    component: MarketingMeetingsPage,
  })
  const router = createRouter({
    routeTree: rootRoute.addChildren([protectedRoute.addChildren([meetingsRoute])]),
    history: createMemoryHistory({ initialEntries: [initialEntry] }),
  })
  const result = render(
    createElement(
      QueryClientProvider,
      { client: queryClient },
      createElement(ToastProvider, null, createElement(RouterProvider, { router })) as ReactNode,
    ),
  )
  return { ...result, queryClient }
}

describe('MarketingMeetingsPage', () => {
  beforeEach(() => {
    vi.spyOn(marketingMeetingsApi, 'list').mockResolvedValue(meetingsResponse)
    vi.spyOn(marketingMeetingsApi, 'detail').mockResolvedValue(meeting)
  })

  afterEach(() => vi.restoreAllMocks())

  it('defaults to upcoming meetings and opens the selected meeting detail', async () => {
    const user = userEvent.setup()
    renderMeetings()

    expect(
      await screen.findByRole('heading', { name: 'Enugu campaign review' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('combobox', { name: 'Meeting status' })).toHaveTextContent('Upcoming')
    await user.click(screen.getByRole('button', { name: 'Open meeting' }))

    expect(await screen.findByText('Attendees: Sam Organizer')).toBeInTheDocument()
    expect(screen.getByText('Meeting & action history')).toBeInTheDocument()
    expect(screen.getByText('updated')).toBeInTheDocument()
  })

  it('shows a filtered-empty meeting state and lets the user clear filters', async () => {
    const user = userEvent.setup()
    vi.mocked(marketingMeetingsApi.list).mockResolvedValue({
      ...meetingsResponse,
      meetings: [],
    })
    renderMeetings(
      { meetings: ['view', 'create', 'update'] },
      '/marketing/marketing-meetings?view=meetings&search=unmatched',
    )

    expect(
      await screen.findByRole('heading', { name: 'No meetings match these filters' }),
    ).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Clear filters' }))

    expect(await screen.findByRole('heading', { name: 'No upcoming meetings' })).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: 'Search' })).toHaveValue('')
  })

  it.each([
    ['actions', 'No actions match these filters'],
    ['decisions', 'No decisions match these filters'],
  ])('shows a filtered-empty state for the %s view', async (view, title) => {
    renderMeetings(
      { meetings: ['view', 'create', 'update'] },
      `/marketing/marketing-meetings?view=${view}&search=unmatched`,
    )

    expect(await screen.findByRole('heading', { name: title })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Clear filters' })).toBeInTheDocument()
  })

  it('supports keyboard selection in the professional meeting-status dropdown', async () => {
    const user = userEvent.setup()
    renderMeetings()

    const status = await screen.findByRole('combobox', { name: 'Meeting status' })
    await user.click(status)
    await waitFor(() => expect(screen.getByRole('option', { name: 'Upcoming' })).toHaveFocus())
    await user.keyboard('{End}{Enter}')

    expect(status).toHaveTextContent('All meetings')
  })

  it('requires an owning branch before scheduling a standalone meeting', async () => {
    const user = userEvent.setup()
    const create = vi.spyOn(marketingMeetingsApi, 'create')
    renderMeetings()

    await user.click(await screen.findByRole('button', { name: 'Schedule meeting' }))
    const dialog = await screen.findByRole('dialog', { name: 'Schedule a Marketing meeting' })
    await user.type(within(dialog).getByLabelText(/Meeting title/), 'Standalone campaign review')
    await user.type(
      within(dialog).getByLabelText(/Agenda/),
      'Review campaign progress and outstanding decisions.',
    )
    await user.click(within(dialog).getByRole('button', { name: 'Schedule meeting' }))

    expect(
      await within(dialog).findByText('Choose an owning branch or a company-wide campaign scope.'),
    ).toBeInTheDocument()
    expect(create).not.toHaveBeenCalled()

    await user.click(within(dialog).getByRole('combobox', { name: 'Owning branch' }))
    await user.click(await screen.findByRole('option', { name: /^Enugu$/ }))
    expect(within(dialog).queryByRole('alert')).not.toBeInTheDocument()
  })

  it('allows decisions to be recorded against a standalone meeting', async () => {
    const user = userEvent.setup()
    const createDecision = vi.spyOn(marketingMeetingsApi, 'createDecision').mockResolvedValue({
      id: 76,
      meeting_id: 11,
      meeting_title: meeting.title,
      campaign_name: '',
      decision_date: '2026-12-09',
      decision: 'Use the branch referral channel for the next campaign.',
      owner: 'Marketing team',
      approver: 'Sam Organizer',
      reason: 'It produced the strongest qualified lead volume.',
    })
    renderMeetings()

    await user.click(await screen.findByRole('button', { name: 'Open meeting' }))
    await user.click(await screen.findByRole('button', { name: 'Record decision' }))
    const detail = await screen.findByRole('dialog', { name: 'Enugu campaign review' })
    await user.type(
      within(detail).getByRole('textbox', { name: 'Decision' }),
      'Use the branch referral channel for the next campaign.',
    )
    await user.type(within(detail).getByLabelText('Owner'), 'Marketing team')
    await user.click(within(detail).getByRole('button', { name: 'Save decision' }))

    await waitFor(() =>
      expect(createDecision).toHaveBeenCalledWith(
        11,
        expect.objectContaining({
          decision: 'Use the branch referral channel for the next campaign.',
          owner: 'Marketing team',
        }),
      ),
    )
  })

  it('shows all actions and decisions even when the meeting list status is Upcoming', async () => {
    const user = userEvent.setup()
    const list = vi.mocked(marketingMeetingsApi.list)
    renderMeetings()

    await user.click(await screen.findByRole('tab', { name: 'Decision register' }))
    await waitFor(() =>
      expect(list).toHaveBeenLastCalledWith(
        expect.objectContaining({ status: 'all' }),
        expect.anything(),
      ),
    )

    await user.click(screen.getByRole('tab', { name: 'Open actions' }))
    await waitFor(() =>
      expect(list).toHaveBeenLastCalledWith(
        expect.objectContaining({ status: 'all' }),
        expect.anything(),
      ),
    )
  })

  it('opens meeting details for editing with the saved values prefilled', async () => {
    const user = userEvent.setup()
    const update = vi.spyOn(marketingMeetingsApi, 'update').mockResolvedValue({
      ...meeting,
      title: 'Enugu campaign review revised',
    })
    renderMeetings(
      { meetings: ['view', 'create', 'update'] },
      '/marketing/marketing-meetings?meeting=11',
    )

    const detail = await screen.findByRole('dialog', { name: 'Enugu campaign review' })
    await user.click(within(detail).getByRole('button', { name: 'Edit meeting' }))

    const edit = await screen.findByRole('dialog', { name: 'Edit Marketing meeting' })
    expect(within(edit).getByLabelText(/Meeting title/)).toHaveValue('Enugu campaign review')
    await user.clear(within(edit).getByLabelText(/Meeting title/))
    await user.type(within(edit).getByLabelText(/Meeting title/), 'Enugu campaign review revised')
    await user.click(within(edit).getByRole('button', { name: 'Save changes' }))

    await waitFor(() =>
      expect(update).toHaveBeenCalledWith(
        11,
        expect.objectContaining({
          title: 'Enugu campaign review revised',
          meeting_date: meeting.meeting_date,
          meeting_time: meeting.meeting_time,
          duration_minutes: meeting.duration_minutes,
        }),
      ),
    )
    await waitFor(() =>
      expect(
        screen.queryByRole('dialog', { name: 'Edit Marketing meeting' }),
      ).not.toBeInTheDocument(),
    )
  })

  it('shows a retry state when a deep-linked meeting cannot load', async () => {
    const user = userEvent.setup()
    const detail = vi.mocked(marketingMeetingsApi.detail)
    const outage = new Error('Temporary detail outage.')
    detail.mockRejectedValueOnce(outage).mockRejectedValueOnce(outage).mockResolvedValue(meeting)
    renderMeetings({ meetings: ['view'] }, '/marketing/marketing-meetings?meeting=999')

    await waitFor(() => expect(detail).toHaveBeenCalled())
    expect(
      await screen.findByRole('button', { name: 'Try again' }, { timeout: 5000 }),
    ).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByText('Attendees: Sam Organizer')).toBeInTheDocument()
  })

  it('keeps an action draft open when the server rejects the save', async () => {
    const user = userEvent.setup()
    vi.spyOn(marketingMeetingsApi, 'createAction').mockRejectedValue(new Error('Action rejected.'))
    renderMeetings()

    await user.click(await screen.findByRole('button', { name: 'Open meeting' }))
    const detail = await screen.findByRole('dialog', { name: 'Enugu campaign review' })
    await user.click(within(detail).getByRole('button', { name: 'Add action' }))
    const actionTitle = within(detail).getByRole('textbox', { name: 'Action' })
    await user.type(actionTitle, 'Confirm the venue availability')
    await user.click(within(detail).getByRole('button', { name: 'Add action' }))

    expect(await within(detail).findByRole('alert')).toBeInTheDocument()
    expect(actionTitle).toHaveValue('Confirm the venue availability')
    expect(within(detail).getByRole('button', { name: 'Add action' })).toBeInTheDocument()
  })
})
