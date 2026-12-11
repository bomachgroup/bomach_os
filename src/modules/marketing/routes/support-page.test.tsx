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
  marketingSupportApi,
  type SupportInquiryDto,
  type SupportInquiryListDto,
} from '../features/support/support.api'
import { validateMarketingSupportSearch } from '../features/support/support.search'
import { MarketingSupportPage } from './support-page'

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

const inquiry: SupportInquiryDto = {
  id: 41,
  lead_name: 'Synthetic Support Contact',
  email: 'support@example.test',
  phone: '+2348000000041',
  source: 'website',
  inquiry_type: 'support',
  priority: 'high',
  status: 'new',
  assigned_agent_id: 23,
  assigned_agent: 'Sam Staff',
  branch_id: 3,
  branch_name: 'Enugu',
  is_missed: false,
  response_time_minutes: null,
  channel: 'website',
  notes: 'Synthetic request for a service update.',
  first_contact_at: null,
  resolved_at: null,
  created_at: '2026-12-09T09:00:00Z',
}

const list: SupportInquiryListDto = {
  total: 1,
  open_count: 1,
  new_count: 1,
  pending_followups: 0,
  avg_response_time: 0,
  response_count: 0,
  limit: 25,
  offset: 0,
  inquiries: [inquiry],
}

function renderSupport(
  permissions: Record<string, string[]> = { leads: ['view', 'create', 'update'] },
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
  const supportRoute = createRoute({
    getParentRoute: () => protectedRoute,
    path: '/marketing/support',
    validateSearch: validateMarketingSupportSearch,
    component: MarketingSupportPage,
  })
  const router = createRouter({
    routeTree: rootRoute.addChildren([protectedRoute.addChildren([supportRoute])]),
    history: createMemoryHistory({ initialEntries: ['/marketing/support'] }),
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

describe('MarketingSupportPage', () => {
  beforeEach(() => {
    vi.spyOn(marketingSupportApi, 'list').mockResolvedValue(list)
    vi.spyOn(marketingSupportApi, 'routingOptions').mockResolvedValue({
      branches: [{ id: 3, name: 'Enugu', branch_id: 3 }],
      agents: [{ id: 23, name: 'Sam Staff', branch_id: 3 }],
    })
    vi.spyOn(marketingSupportApi, 'detail').mockResolvedValue(inquiry)
    vi.spyOn(marketingSupportApi, 'followUps').mockResolvedValue([])
  })

  afterEach(() => vi.restoreAllMocks())

  it('shows scoped queue metrics and explicitly omits an unrecorded response average', async () => {
    renderSupport({ leads: ['view'] })

    expect(await screen.findByText('Synthetic Support Contact')).toBeInTheDocument()
    expect(screen.getByText('Average first response')).toBeInTheDocument()
    const metric = screen.getByText('Average first response').parentElement
    expect(metric).toHaveTextContent('—')
    expect(metric).toHaveTextContent('No response times recorded')
    expect(screen.queryByRole('button', { name: /new inquiry/i })).not.toBeInTheDocument()
  })

  it('creates an inquiry through the two-step flow and preserves backend success feedback', async () => {
    const user = userEvent.setup()
    const create = vi.spyOn(marketingSupportApi, 'create').mockResolvedValue({
      ...inquiry,
      id: 42,
      lead_name: 'Synthetic New Contact',
    })
    renderSupport()

    await user.click(await screen.findByRole('button', { name: /create inquiry/i }))
    const dialog = await screen.findByRole('dialog', { name: /create support inquiry/i })
    await user.type(within(dialog).getByLabelText(/customer name/i), 'Synthetic New Contact')
    await user.type(within(dialog).getByLabelText(/phone number/i), '+2348000000042')
    await user.type(
      within(dialog).getByRole('textbox', { name: /customer request/i }),
      'Synthetic request to test routing.',
    )
    await user.click(within(dialog).getByRole('button', { name: 'Continue' }))
    expect(within(dialog).getByText('Classify and route')).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Create inquiry' }))

    await waitFor(() =>
      expect(create).toHaveBeenCalledWith(
        expect.objectContaining({
          lead_name: 'Synthetic New Contact',
          phone: '+2348000000042',
          inquiry_type: 'support',
          source: 'website',
          notes: 'Synthetic request to test routing.',
        }),
      ),
    )
    expect(await screen.findByText('Inquiry created')).toBeInTheDocument()
    expect(
      screen.queryByRole('dialog', { name: /create support inquiry/i }),
    ).not.toBeInTheDocument()
  }, 30_000)

  it('shows inline required-field errors before advancing the inquiry flow', async () => {
    const user = userEvent.setup()
    renderSupport()

    await user.click(await screen.findByRole('button', { name: /create inquiry/i }))
    const dialog = await screen.findByRole('dialog', { name: /create support inquiry/i })
    await user.click(within(dialog).getByRole('button', { name: 'Continue' }))

    expect(within(dialog).getByText('Enter the customer’s name.')).toBeInTheDocument()
    expect(within(dialog).getByLabelText(/customer name/i)).toHaveAttribute('aria-invalid', 'true')
    expect(within(dialog).getByText('Capture the request')).toBeInTheDocument()
  })

  it('limits assignment options to the selected branch while creating an inquiry', async () => {
    const user = userEvent.setup()
    vi.spyOn(marketingSupportApi, 'routingOptions').mockResolvedValue({
      branches: [
        { id: 3, name: 'Enugu', branch_id: 3 },
        { id: 4, name: 'Abuja', branch_id: 4 },
      ],
      agents: [
        { id: 23, name: 'Sam Staff', branch_id: 3 },
        { id: 24, name: 'Alex Agent', branch_id: 4 },
        { id: 25, name: 'Branchless Agent', branch_id: null },
      ],
    })
    renderSupport()

    await user.click(await screen.findByRole('button', { name: /create inquiry/i }))
    const dialog = await screen.findByRole('dialog', { name: /create support inquiry/i })
    await user.type(within(dialog).getByLabelText(/customer name/i), 'Synthetic Branch Contact')
    await user.type(within(dialog).getByLabelText(/phone number/i), '+2348000000043')
    await user.type(
      within(dialog).getByRole('textbox', { name: /customer request/i }),
      'Synthetic request to verify branch assignment.',
    )
    await user.click(within(dialog).getByRole('button', { name: 'Continue' }))

    await user.click(within(dialog).getByRole('combobox', { name: 'Branch' }))
    await user.click(within(dialog).getByRole('option', { name: 'Enugu' }))
    await user.click(within(dialog).getByRole('combobox', { name: 'Assigned agent' }))

    expect(within(dialog).getByRole('option', { name: 'Sam Staff' })).toBeInTheDocument()
    expect(within(dialog).queryByRole('option', { name: 'Alex Agent' })).not.toBeInTheDocument()
    expect(
      within(dialog).queryByRole('option', { name: 'Branchless Agent' }),
    ).not.toBeInTheDocument()
  }, 30_000)

  it('opens inquiry details and loads follow-ups only for the selected record', async () => {
    const user = userEvent.setup()
    renderSupport({ leads: ['view'] })

    await user.click(await screen.findByRole('button', { name: /view inquiry/i }))
    const detailDialog = await screen.findByRole('dialog', { name: /inquiry #41/i })
    expect(
      within(detailDialog).getByText('Synthetic request for a service update.'),
    ).toBeInTheDocument()
    expect(marketingSupportApi.followUps).toHaveBeenCalledWith(41, expect.anything())
    expect(
      within(detailDialog).getByText('No follow-ups are scheduled for this inquiry.'),
    ).toBeInTheDocument()
  })

  it('disables an unchanged status save and persists a selected status change', async () => {
    const user = userEvent.setup()
    const updateStatus = vi.spyOn(marketingSupportApi, 'updateStatus').mockResolvedValue({
      ...inquiry,
      status: 'contacted',
    })
    renderSupport()

    await user.click(await screen.findByRole('button', { name: /view inquiry/i }))
    const detailDialog = await screen.findByRole('dialog', { name: /inquiry #41/i })
    const saveStatus = within(detailDialog).getByRole('button', { name: 'Save status' })
    expect(saveStatus).toBeDisabled()
    expect(updateStatus).not.toHaveBeenCalled()

    await user.click(within(detailDialog).getByRole('combobox', { name: 'Status' }))
    await user.click(screen.getByRole('option', { name: 'Contacted' }))
    expect(saveStatus).toBeEnabled()
    await user.click(saveStatus)

    await waitFor(() => expect(updateStatus).toHaveBeenCalledWith(41, 'contacted'))
    expect(await screen.findByText('Inquiry updated')).toBeInTheDocument()
  })

  it('shows an actionable error when saving an inquiry status fails', async () => {
    const user = userEvent.setup()
    vi.spyOn(marketingSupportApi, 'updateStatus').mockRejectedValue(new Error('Synthetic failure'))
    renderSupport()

    await user.click(await screen.findByRole('button', { name: /view inquiry/i }))
    const detailDialog = await screen.findByRole('dialog', { name: /inquiry #41/i })
    await user.click(within(detailDialog).getByRole('combobox', { name: 'Status' }))
    await user.click(screen.getByRole('option', { name: 'Contacted' }))
    await user.click(within(detailDialog).getByRole('button', { name: 'Save status' }))

    expect(await within(detailDialog).findByText('Status was not updated')).toBeInTheDocument()
    expect(within(detailDialog).getByRole('alert')).toHaveTextContent(
      'An unexpected problem occurred. Please try again.',
    )
  })
})
