import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
} from '@tanstack/react-router'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createElement, type ReactNode } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { AUTH_SESSION_QUERY_KEY, type AuthenticatedSession } from '@/shared/auth/session'
import { ToastProvider } from '@/shared/feedback/toast-provider'
import { playbooksApi, type SalesPlaybook } from '../features/playbooks/playbooks.api'
import { validateMarketingPlaybooksSearch } from '../features/playbooks/playbooks.search'
import { MarketingPlaybooksPage } from './playbooks-page'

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

function renderPlaybooks() {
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
    permissions: { revenue_execution: ['view', 'create', 'update'] },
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
  const playbooksRoute = createRoute({
    getParentRoute: () => protectedRoute,
    path: '/marketing/playbooks',
    validateSearch: validateMarketingPlaybooksSearch,
    component: MarketingPlaybooksPage,
  })
  const router = createRouter({
    routeTree: rootRoute.addChildren([protectedRoute.addChildren([playbooksRoute])]),
    history: createMemoryHistory({ initialEntries: ['/marketing/playbooks'] }),
  })
  return render(
    createElement(
      QueryClientProvider,
      { client: queryClient },
      createElement(ToastProvider, null, createElement(RouterProvider, { router })) as ReactNode,
    ),
  )
}

const playbook: SalesPlaybook = {
  id: 18,
  title: 'Engineering project qualification for investor clients',
  division: 'engineering',
  division_display: 'Engineering & Construction',
  stage: 'qualification',
  stage_display: 'Qualification',
  persona: 'diaspora_investor',
  persona_display: 'Diaspora Investor',
  objective: 'Confirm project scope, decision authority, and investment timing.',
  opening_script: 'Thank you for considering our engineering team.',
  questions: ['What outcome are you working toward?'],
  proof_to_use: 'Share a relevant project example.',
  primary_cta: 'Arrange a technical review.',
  exit_criteria: 'A technical review is agreed with the decision maker.',
  status: 'active',
  branch_id: null,
  branch_name: null,
  created_by_id: 7,
  sort_order: 1,
  created_at: '2026-12-01T00:00:00Z',
  updated_at: '2026-12-01T00:00:00Z',
  objections: [],
}

describe('MarketingPlaybooksPage guide details', () => {
  const clipboardDescriptor = Object.getOwnPropertyDescriptor(navigator, 'clipboard')

  afterEach(() => {
    vi.restoreAllMocks()
    if (clipboardDescriptor) {
      Object.defineProperty(navigator, 'clipboard', clipboardDescriptor)
    } else {
      Reflect.deleteProperty(navigator, 'clipboard')
    }
  })

  async function openGuide(user: ReturnType<typeof userEvent.setup>) {
    vi.spyOn(playbooksApi, 'list').mockResolvedValue({ count: 1, playbooks: [playbook] })
    vi.spyOn(playbooksApi, 'detail').mockResolvedValue(playbook)
    renderPlaybooks()
    await user.click(
      await screen.findByRole('button', {
        name: 'View Engineering project qualification for investor clients',
      }),
    )
    return screen.findByRole('dialog', { name: 'Sales playbook details' })
  }

  it('opens the selected guide in a dialog from its View action', async () => {
    const user = userEvent.setup()
    const dialog = await openGuide(user)
    expect(within(dialog).getByRole('heading', { name: playbook.title })).toBeInTheDocument()
    expect(within(dialog).getByText(playbook.objective)).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: 'Edit' })).toBeInTheDocument()
  })

  it('shows a success toast after copying a guide', async () => {
    const user = userEvent.setup()
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    })
    const dialog = await openGuide(user)

    await user.click(within(dialog).getByRole('button', { name: 'Copy guide' }))

    expect(writeText).toHaveBeenCalledWith(
      expect.stringContaining('Engineering project qualification for investor clients'),
    )
    expect(await screen.findByText('Guide copied')).toBeInTheDocument()
  })

  it('shows an error toast when browser clipboard access fails', async () => {
    const user = userEvent.setup()
    const writeText = vi.fn().mockRejectedValue(new Error('Permission denied'))
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    })
    const dialog = await openGuide(user)

    await user.click(within(dialog).getByRole('button', { name: 'Copy guide' }))

    expect(await screen.findByText('Could not copy guide')).toBeInTheDocument()
    expect(
      screen.getByText('Clipboard access was blocked. Check browser permissions and try again.'),
    ).toBeInTheDocument()
  })
})
