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
  marketingApprovalsApi,
  type MarketingApprovalItem,
  type MarketingApprovalList,
} from '../features/approvals/approvals.api'
import { validateMarketingApprovalsSearch } from '../features/approvals/approvals.search'
import { MarketingApprovalsPage } from './approvals-page'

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
      email: 'reviewer@example.test',
      username: 'reviewer',
      first_name: 'Sam',
      last_name: 'Reviewer',
      is_verified: true,
      created_at: '2026-12-01T00:00:00Z',
      role: null,
      permissions: {},
    },
    employee: {
      id: 23,
      user_id: 7,
      employee_id: 'EMP-007',
      username: 'reviewer',
      email: 'reviewer@example.test',
      first_name: 'Sam',
      last_name: 'Reviewer',
    },
    roles: [],
    permissions,
  }
}

const review: MarketingApprovalItem = {
  source_type: 'campaign_request',
  source_id: 91,
  branch_id: 3,
  branch_name: 'Enugu',
  source_status: 'under_review',
  submitted_at: '2026-12-08T09:00:00Z',
  submitted_by_id: 12,
  submitted_by_name: 'Marketing Staff',
  title: 'December property campaign',
  description: 'Review the planned campaign request.',
  context: { budget: 125000, objective: 'Generate qualified leads' },
  source_link: '/marketing/campaigns/91',
  review_id: 501,
  review_status: 'pending',
  current_round: 1,
  assigned_reviewers: [
    {
      id: 801,
      reviewer_id: 7,
      reviewer_name: 'Sam Reviewer',
      round: 1,
      status: 'pending',
      note: '',
      is_current_user: true,
    },
  ],
  assigned_to_me: true,
  can_route: false,
  events: [],
}

const approvalList: MarketingApprovalList = {
  count: 1,
  items: [review],
  branches: [{ id: 3, name: 'Enugu' }],
  can_manage_routing: false,
  review_types: [{ value: 'campaign_request', label: 'Campaign request' }],
}

function renderApprovals(
  permissions: Record<string, string[]> = { marketing_approvals: ['list', 'review'] },
  initialEntry = '/marketing/approvals',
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
  const approvalsRoute = createRoute({
    getParentRoute: () => protectedRoute,
    path: '/marketing/approvals',
    validateSearch: validateMarketingApprovalsSearch,
    component: MarketingApprovalsPage,
  })
  const router = createRouter({
    routeTree: rootRoute.addChildren([protectedRoute.addChildren([approvalsRoute])]),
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

describe('MarketingApprovalsPage', () => {
  beforeEach(() => {
    vi.spyOn(marketingApprovalsApi, 'list').mockResolvedValue(approvalList)
  })

  afterEach(() => vi.restoreAllMocks())

  it('opens on My assigned reviews and displays assigned reviewer context', async () => {
    renderApprovals()

    expect(
      await screen.findByRole('heading', { name: 'December property campaign' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'My assigned reviews' })).toHaveAttribute(
      'aria-selected',
      'true',
    )
    expect(screen.getByText('Review team · Round 1')).toBeInTheDocument()
    expect(screen.getByText('Sam Reviewer (you)')).toBeInTheDocument()
  })

  it('highlights and focuses a review opened from its notification link', async () => {
    renderApprovals(
      { marketing_approvals: ['list', 'review'] },
      '/marketing/approvals?queue=mine&status=all&type=campaign_request&review_id=501',
    )

    const target = await screen.findByLabelText('Notification target: December property campaign')
    expect(target).toHaveAttribute('id', 'marketing-review-501')
    expect(target).toHaveClass('ring-2')
  })

  it('does not reveal details when a notification target is outside the current queue', async () => {
    renderApprovals(
      { marketing_approvals: ['list', 'review'] },
      '/marketing/approvals?queue=mine&status=all&review_id=999',
    )

    expect(
      await screen.findByText(/may have been completed, removed from your assignment/i),
    ).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'December property campaign' })).toBeInTheDocument()
    expect(document.getElementById('marketing-review-999')).not.toBeInTheDocument()
  })

  it('shows reviewer choices in the routing dialog and updates the selection count', async () => {
    const user = userEvent.setup()
    const reviewer = {
      user_id: 44,
      employee_id: 144,
      name: 'Ada Mensah',
      email: 'ada@example.test',
      branch_id: 3,
      branch_name: 'Enugu',
      role_name: 'Marketing Reviewer',
    }
    vi.mocked(marketingApprovalsApi.list).mockResolvedValue({
      ...approvalList,
      can_manage_routing: true,
    })
    vi.spyOn(marketingApprovalsApi, 'routing').mockResolvedValue({
      items: [
        { review_type: 'campaign_request', branch_id: null, reviewer_ids: [reviewer.user_id] },
      ],
    })
    vi.spyOn(marketingApprovalsApi, 'routingOptions').mockResolvedValue({ reviewers: [reviewer] })
    renderApprovals()

    await user.click(await screen.findByRole('button', { name: 'Routing rules' }))

    const dialog = await screen.findByRole('dialog', { name: 'Reviewer routing' })
    const checkbox = await within(dialog).findByRole('checkbox', { name: 'Select Ada Mensah' })
    expect(checkbox).toBeChecked()
    expect(within(dialog).getByText('Marketing Reviewer')).toBeInTheDocument()
    expect(within(dialog).getByText('1 selected')).toBeInTheDocument()

    await user.click(checkbox)

    expect(checkbox).not.toBeChecked()
    expect(within(dialog).getByText('0 selected')).toBeInTheDocument()
  })

  it('does not offer reviewer reassignment for a completed review', async () => {
    vi.mocked(marketingApprovalsApi.list).mockResolvedValue({
      ...approvalList,
      items: [
        {
          ...review,
          source_status: 'approved',
          review_status: 'approved',
          can_route: true,
        },
      ],
    })
    renderApprovals(
      { marketing_approvals: ['list', 'manage_routing'] },
      '/marketing/approvals?queue=all&status=all',
    )

    expect(
      await screen.findByRole('heading', { name: 'December property campaign' }),
    ).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Manage reviewers' })).not.toBeInTheDocument()
  })

  it('saves selected reviewers and closes the dialog after success', async () => {
    const user = userEvent.setup()
    const reviewer = {
      user_id: 44,
      employee_id: 144,
      name: 'Ada Mensah',
      email: 'ada@example.test',
      branch_id: 3,
      branch_name: 'Enugu',
      role_name: 'Marketing Reviewer',
    }
    vi.mocked(marketingApprovalsApi.list).mockResolvedValue({
      ...approvalList,
      items: [{ ...review, can_route: true }],
    })
    vi.spyOn(marketingApprovalsApi, 'routingOptions').mockResolvedValue({ reviewers: [reviewer] })
    const route = vi.spyOn(marketingApprovalsApi, 'route').mockResolvedValue(review)
    renderApprovals({ marketing_approvals: ['list', 'manage_routing'] })

    const card = (
      await screen.findByRole('heading', { name: 'December property campaign' })
    ).closest<HTMLElement>('div.rounded-control.bg-surface')
    if (!card) throw new Error('Review card container was not rendered.')
    await user.click(within(card).getByRole('button', { name: 'Manage reviewers' }))

    const dialog = await screen.findByRole('dialog', { name: 'Manage reviewers' })
    await user.click(within(dialog).getByRole('checkbox', { name: 'Select Ada Mensah' }))
    expect(within(dialog).getByText('2 selected')).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Save reviewers' }))

    await waitFor(() => expect(route).toHaveBeenCalledWith('campaign_request', 91, [7, 44]))
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'Manage reviewers' })).not.toBeInTheDocument(),
    )
  })

  it('keeps reviewer assignment failures inside the dialog', async () => {
    const user = userEvent.setup()
    const reviewer = {
      user_id: 44,
      employee_id: 144,
      name: 'Ada Mensah',
      email: 'ada@example.test',
      branch_id: 3,
      branch_name: 'Enugu',
      role_name: 'Marketing Reviewer',
    }
    vi.mocked(marketingApprovalsApi.list).mockResolvedValue({
      ...approvalList,
      items: [{ ...review, can_route: true }],
    })
    vi.spyOn(marketingApprovalsApi, 'routingOptions').mockResolvedValue({ reviewers: [reviewer] })
    vi.spyOn(marketingApprovalsApi, 'route').mockRejectedValue(new Error('Assignment conflict.'))
    renderApprovals({ marketing_approvals: ['list', 'manage_routing'] })

    const card = (
      await screen.findByRole('heading', { name: 'December property campaign' })
    ).closest<HTMLElement>('div.rounded-control.bg-surface')
    if (!card) throw new Error('Review card container was not rendered.')
    await user.click(within(card).getByRole('button', { name: 'Manage reviewers' }))

    const dialog = await screen.findByRole('dialog', { name: 'Manage reviewers' })
    await user.click(within(dialog).getByRole('button', { name: 'Save reviewers' }))

    expect(await within(dialog).findByRole('alert')).toBeInTheDocument()
    expect(screen.getByRole('dialog', { name: 'Manage reviewers' })).toBeInTheDocument()
    expect(screen.queryByRole('alert', { name: 'Action needs attention' })).not.toBeInTheDocument()
  })

  it('uses the branded review-type dropdown and updates the selected filter', async () => {
    const user = userEvent.setup()
    renderApprovals()

    await screen.findByText('Review team · Round 1')
    const reviewType = screen.getByRole('combobox', { name: 'Review type' })
    await user.click(reviewType)
    await user.click(screen.getByRole('option', { name: 'Partner work report' }))

    expect(reviewType).toHaveTextContent('Partner work report')
  })

  it('requires actionable feedback and submits a changes-requested decision', async () => {
    const user = userEvent.setup()
    const decide = vi.spyOn(marketingApprovalsApi, 'decide').mockResolvedValue({
      ...review,
      review_status: 'changes_requested',
    })
    renderApprovals()
    const heading = await screen.findByRole('heading', { name: 'December property campaign' })
    const card = heading.closest<HTMLElement>('[class*="rounded-control"]')
    if (!card) throw new Error('Review card container was not rendered.')

    await user.click(within(card).getByRole('button', { name: 'Request changes' }))
    const note = within(card).getByRole('textbox', { name: 'Requested changes' })
    await user.type(note, 'Please clarify the target audience and channel mix.')
    await user.click(within(card).getByRole('button', { name: 'Request changes' }))

    await waitFor(() =>
      expect(decide).toHaveBeenCalledWith(
        'campaign_request',
        91,
        'request_changes',
        'Please clarify the target audience and channel mix.',
      ),
    )
    expect(await screen.findByText('December property campaign was updated.')).toBeInTheDocument()
  })

  it('offers reject and approve, but not request-changes, for commission reviews', async () => {
    const user = userEvent.setup()
    const commission: MarketingApprovalItem = {
      ...review,
      source_type: 'partner_commission',
      source_id: 92,
      review_id: 502,
      title: 'Partner commission verification',
      source_link: '/marketing/partner-portal',
    }
    vi.mocked(marketingApprovalsApi.list).mockResolvedValue({
      ...approvalList,
      items: [commission],
    })
    const decide = vi.spyOn(marketingApprovalsApi, 'decide').mockResolvedValue({
      ...commission,
      review_status: 'rejected',
    })
    renderApprovals(undefined, '/marketing/approvals?queue=all&status=all')

    const heading = await screen.findByRole('heading', { name: 'Partner commission verification' })
    const card = heading.closest<HTMLElement>('[class*="rounded-control"]')
    if (!card) throw new Error('Commission review card was not rendered.')
    expect(within(card).queryByRole('button', { name: 'Request changes' })).not.toBeInTheDocument()
    await user.click(within(card).getByRole('button', { name: 'Reject' }))
    await user.type(
      within(card).getByRole('textbox', { name: 'Rejection reason' }),
      'Verify the approved rate.',
    )
    await user.click(within(card).getByRole('button', { name: 'Reject item' }))

    await waitFor(() =>
      expect(decide).toHaveBeenCalledWith(
        'partner_commission',
        92,
        'reject',
        'Verify the approved rate.',
      ),
    )
  })

  it('keeps review decision failures inside the affected review card', async () => {
    const user = userEvent.setup()
    vi.spyOn(marketingApprovalsApi, 'decide').mockRejectedValue(new Error('Review conflict.'))
    renderApprovals()

    const heading = await screen.findByRole('heading', { name: 'December property campaign' })
    const card = heading.closest<HTMLElement>('[class*="rounded-control"]')
    if (!card) throw new Error('Review card was not rendered.')
    await user.click(within(card).getByRole('button', { name: 'Approve' }))

    expect(await within(card).findByRole('alert')).toBeInTheDocument()
    expect(screen.queryByRole('alert', { name: 'Action needs attention' })).not.toBeInTheDocument()
  })
})
