import { createElement, type AnchorHTMLAttributes, type ReactNode } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const routerMocks = vi.hoisted(() => ({
  pathname: '/dashboard',
  navigate: vi.fn(async () => undefined),
  subscribe: vi.fn(() => () => undefined),
}))

const notificationMocks = vi.hoisted(() => ({
  list: vi.fn(),
  stats: vi.fn(),
  markRead: vi.fn(),
  markAllRead: vi.fn(),
}))

vi.mock('@tanstack/react-router', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@tanstack/react-router')>()
  return {
    ...actual,
    Link: ({
      to,
      children,
      ...props
    }: AnchorHTMLAttributes<HTMLAnchorElement> & { to: string; children: ReactNode }) =>
      createElement('a', { ...props, href: to }, children),
    Outlet: () => null,
    useNavigate: () => routerMocks.navigate,
    useRouter: () => ({ subscribe: routerMocks.subscribe }),
    useRouterState: ({
      select,
    }: {
      select: (state: { location: { pathname: string; href: string } }) => unknown
    }) => select({ location: { pathname: routerMocks.pathname, href: routerMocks.pathname } }),
  }
})

vi.mock('@/shared/auth/auth.api', () => ({
  authApi: {
    logout: vi.fn(async () => ({ success: true })),
  },
}))

vi.mock('@/shared/notifications/notifications.api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/shared/notifications/notifications.api')>()
  return { ...actual, notificationApi: notificationMocks }
})

import { AppShell } from './app-shell'
import { authApi } from '@/shared/auth/auth.api'
import { AUTH_SESSION_QUERY_KEY, type AuthenticatedSession } from '@/shared/auth/session'
import { notificationApi, type NotificationDto } from '@/shared/notifications/notifications.api'
import { ToastProvider } from '@/shared/feedback/toast-provider'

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

function session(
  permissions: Record<string, string[]> = { employees: ['list'] },
): AuthenticatedSession {
  return {
    user: {
      id: 7,
      email: 'staff@example.com',
      username: 'staff',
      first_name: 'Staff',
      last_name: 'User',
      is_verified: true,
      created_at: '2026-01-01T00:00:00Z',
      role: null,
      permissions: {},
    },
    employee: {
      user_id: 7,
      employee_id: 'EMP-7',
      username: 'staff',
      email: 'staff@example.com',
      first_name: 'Staff',
      last_name: 'User',
      designation: 'Coordinator',
    },
    roles: [{ id: 1, name: 'Staff', permissions }],
    permissions,
  }
}

function notification(overrides: Partial<NotificationDto> = {}): NotificationDto {
  return {
    id: 81,
    title: 'Leave request needs review',
    message: 'A leave request has been submitted for your review.',
    notification_type: 'approval',
    is_read: false,
    link: '/hr/leave-request',
    metadata: {},
    created_at: '2026-10-17T09:00:00Z',
    event_type: 'leave.requested',
    priority: 'normal',
    action: 'Review request',
    entity_type: 'leave_request',
    entity_id: '81',
    ...overrides,
  }
}

function renderShell(permissions?: Record<string, string[]>) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  queryClient.setQueryData(AUTH_SESSION_QUERY_KEY, session(permissions))
  const result = render(
    createElement(
      QueryClientProvider,
      { client: queryClient },
      createElement(ToastProvider, null, createElement(AppShell)),
    ),
  )
  return { queryClient, ...result }
}

function useDesktopViewport() {
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: query === '(min-width: 1100px)',
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  })
}

beforeEach(() => {
  localStorage.clear()
  routerMocks.pathname = '/dashboard'
  vi.clearAllMocks()
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  })
  notificationMocks.list.mockResolvedValue({ items: [], count: 0 })
  notificationMocks.stats.mockResolvedValue({ unread_count: 0 })
  notificationMocks.markRead.mockResolvedValue(notification({ is_read: true }))
  notificationMocks.markAllRead.mockResolvedValue({ detail: 'Marked notifications as read' })
})

describe('authenticated app shell', () => {
  it('filters sidebar destinations by both menu visibility and route permission', () => {
    renderShell({ employees: ['list'] })

    fireEvent.click(screen.getByRole('button', { name: 'HR module' }))

    expect(screen.getByRole('link', { name: /Employees/ })).toHaveAttribute('href', '/hr/employees')
    expect(screen.queryByRole('link', { name: /Roles & Permissions/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Recruitment/ })).not.toBeInTheDocument()
  })

  it('shows Marketing inside the shared sidebar using route-specific permissions', async () => {
    const user = userEvent.setup()
    renderShell({ marketing_campaigns: ['list'], leads: ['list'], stats: ['view'] })

    expect(screen.queryByRole('button', { name: /Switch workspace/ })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Marketing module' }))
    expect(routerMocks.navigate).not.toHaveBeenCalled()
    await user.click(
      screen.getByRole('button', { name: 'Campaigns & content navigation subgroup' }),
    )

    expect(screen.getByRole('link', { name: 'Campaigns' })).toHaveAttribute(
      'href',
      '/marketing/campaigns',
    )
    await user.click(screen.getByRole('button', { name: 'Leads & pipeline navigation subgroup' }))
    expect(screen.getByRole('link', { name: 'CRM pipeline' })).toHaveAttribute(
      'href',
      '/marketing/pipeline',
    )
    expect(screen.queryByRole('link', { name: 'Sales playbooks' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Funnel audit' })).not.toBeInTheDocument()
  })

  it('opens the Marketing view for a deep link and returns to modules without navigating', async () => {
    routerMocks.pathname = '/marketing/campaigns'
    const user = userEvent.setup()
    renderShell({ marketing_campaigns: ['list'] })

    expect(screen.getByRole('region', { name: 'Marketing navigation' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Campaigns' })).toHaveAttribute('aria-current', 'page')

    await user.click(screen.getByRole('button', { name: 'Back to all modules' }))
    expect(screen.getByRole('button', { name: 'Marketing module' })).toBeInTheDocument()
    expect(routerMocks.navigate).not.toHaveBeenCalled()
    expect(screen.queryByRole('region', { name: 'My Work' })).not.toBeInTheDocument()
  })

  it('keeps the selected navigation link in sync with router location changes', () => {
    const { queryClient, rerender } = renderShell({ employees: ['list'] })
    const renderApp = () =>
      rerender(createElement(QueryClientProvider, { client: queryClient }, createElement(AppShell)))

    expect(screen.getByRole('region', { name: 'Business modules' })).toBeInTheDocument()
    routerMocks.pathname = '/hr/employees'
    renderApp()
    expect(screen.getByRole('link', { name: 'Employees' })).toHaveAttribute('aria-current', 'page')
    routerMocks.pathname = '/dashboard'
    renderApp()
    expect(screen.getByRole('region', { name: 'Business modules' })).toBeInTheDocument()
  })

  it('follows route changes after an area was selected locally', async () => {
    const user = userEvent.setup()
    const { queryClient, rerender } = renderShell({
      employees: ['list'],
      marketing_campaigns: ['list'],
    })
    const renderApp = () =>
      rerender(createElement(QueryClientProvider, { client: queryClient }, createElement(AppShell)))

    expect(screen.getByRole('region', { name: 'My Work' })).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Favorites' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Marketing module' }))
    expect(screen.getByRole('region', { name: 'Marketing navigation' })).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'My Work' })).not.toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Favorites' })).not.toBeInTheDocument()

    routerMocks.pathname = '/hr/employees'
    renderApp()

    await waitFor(() =>
      expect(screen.getByRole('region', { name: 'HR navigation' })).toBeInTheDocument(),
    )
    expect(screen.queryByRole('region', { name: 'Marketing navigation' })).not.toBeInTheDocument()
  })

  it('shows the employee-owned scorecard under My Work', async () => {
    routerMocks.pathname = '/hr/monthly-scorecard'
    renderShell({ monthly_scorecards: ['view_own'] })

    const scorecard = screen.getByRole('link', { name: 'My Scorecard' })
    expect(scorecard).toHaveAttribute('href', '/hr/monthly-scorecard')
    expect(scorecard).toHaveAttribute('aria-current', 'page')
    expect(screen.queryByRole('link', { name: 'Monthly Scorecard' })).not.toBeInTheDocument()
  })

  it('shows Operations routes in Flutter order and includes them in permitted page search', async () => {
    const user = userEvent.setup()
    renderShell({
      projects: ['list'],
      worksites: ['list'],
      tasks: ['list'],
      engineering_site_reports: ['list'],
      survey_site_reports: ['list'],
      contracts: ['list'],
      meetings: ['list'],
    })

    const navigation = screen.getByRole('navigation', { name: 'Main navigation' })
    await user.click(within(navigation).getByRole('button', { name: 'Operations module' }))

    const links = within(navigation).getAllByRole('link')
    const operationsPaths = links
      .map((link) => link.getAttribute('href'))
      .filter((path) =>
        [
          '/operations',
          '/works/projects',
          '/works/worksite',
          '/works/tasks',
          '/works/engineering-site-reports',
          '/works/survey-site-reports',
          '/works/contracts',
          '/hr/meetings',
        ].includes(path ?? ''),
      )
    expect(operationsPaths).toEqual([
      '/operations',
      '/works/projects',
      '/works/worksite',
      '/works/tasks',
      '/works/engineering-site-reports',
      '/works/survey-site-reports',
      '/works/contracts',
      '/hr/meetings',
    ])

    await user.keyboard('{Control>}k{/Control}')
    const search = within(screen.getByRole('dialog', { name: 'Search pages' })).getByRole(
      'combobox',
      { name: 'Search pages' },
    )
    await user.type(search, 'Engineering Site Reports')
    expect(screen.getByRole('listbox', { name: 'Matching destinations' })).toBeInTheDocument()
    await user.keyboard('{Enter}')
    expect(routerMocks.navigate).toHaveBeenCalledWith({ to: '/works/engineering-site-reports' })
  })

  it('opens the command palette from Ctrl/Cmd+K and navigates to a permitted result', async () => {
    const user = userEvent.setup()
    renderShell({ employees: ['list'] })

    await user.keyboard('{Control>}k{/Control}')
    const search = within(screen.getByRole('dialog', { name: 'Search pages' })).getByRole(
      'combobox',
      { name: 'Search pages' },
    )
    expect(search).toHaveFocus()
    await user.type(search, 'Employees')
    expect(screen.getByRole('listbox', { name: 'Matching destinations' })).toBeInTheDocument()
    await user.keyboard('{Enter}')

    expect(routerMocks.navigate).toHaveBeenCalledWith({ to: '/hr/employees' })
    expect(screen.queryByRole('listbox', { name: 'Matching destinations' })).not.toBeInTheDocument()
  })

  it('pins destinations and saves the collapsed sidebar preference', async () => {
    useDesktopViewport()
    const user = userEvent.setup()
    renderShell({ employees: ['list'] })

    await user.click(screen.getByRole('button', { name: 'HR module' }))
    expect(screen.queryByRole('region', { name: 'My Work' })).not.toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Favorites' })).not.toBeInTheDocument()

    const employees = screen.getByRole('link', { name: 'Employees' })
    fireEvent.focus(employees)
    await user.click(screen.getByRole('button', { name: 'Pin Employees' }))
    expect(screen.getAllByRole('button', { name: 'Unpin Employees' })).toHaveLength(1)
    await user.click(screen.getByRole('button', { name: 'Back to all modules' }))
    expect(screen.getAllByRole('button', { name: 'Unpin Employees' })).toHaveLength(1)
    expect(screen.getByRole('region', { name: 'Favorites' })).toHaveClass('bg-surface-muted/35')
    expect(
      within(screen.getByRole('region', { name: 'Favorites' })).getByRole('link', {
        name: 'Employees',
      }),
    ).toHaveAttribute('href', '/hr/employees')
    expect(screen.getByRole('button', { name: 'Unpin Employees' })).toHaveClass('nav-pinned-toggle')
    await waitFor(() =>
      expect(
        JSON.parse(localStorage.getItem('bomach.sidebar.preferences.v2') ?? '{}').pinnedPaths,
      ).toContain('/hr/employees'),
    )

    const sidebar = screen.getByRole('complementary')
    await user.click(within(sidebar).getByRole('button', { name: 'Collapse sidebar' }))
    await waitFor(() =>
      expect(
        JSON.parse(localStorage.getItem('bomach.sidebar.preferences.v2') ?? '{}').collapsed,
      ).toBe(true),
    )
    expect(within(sidebar).getByRole('button', { name: 'Expand sidebar' })).toBeInTheDocument()
  })

  it('keeps the desktop sidebar collapsed until its explicit footer control is used', async () => {
    useDesktopViewport()
    localStorage.setItem(
      'bomach.sidebar.preferences.v2',
      JSON.stringify({
        collapsed: true,
        expandedGroups: ['Dashboard'],
        expandedCategories: [],
        collapsedCategories: [],
      }),
    )
    renderShell({ employees: ['list'] })

    const sidebar = screen.getByRole('complementary')
    expect(within(sidebar).getByRole('button', { name: 'Expand sidebar' })).toBeInTheDocument()
    expect(within(sidebar).getByRole('button', { name: 'Services, coming soon' })).toBeDisabled()
    expect(within(sidebar).getByRole('button', { name: 'Finance, coming soon' })).toBeDisabled()
    fireEvent.mouseEnter(sidebar)
    expect(within(sidebar).getByRole('button', { name: 'Expand sidebar' })).toBeInTheDocument()
    expect(within(sidebar).getByRole('button', { name: 'Search pages' })).toBeInTheDocument()

    await userEvent.setup().click(within(sidebar).getByRole('button', { name: 'Expand sidebar' }))
    expect(within(sidebar).getByRole('button', { name: 'Collapse sidebar' })).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Business modules' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Services, coming soon' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Finance, coming soon' })).toBeDisabled()
  })

  it('opens and focuses the selected module when its collapsed sidebar icon is clicked', async () => {
    useDesktopViewport()
    localStorage.setItem(
      'bomach.sidebar.preferences.v2',
      JSON.stringify({
        collapsed: true,
        expandedGroups: ['Dashboard'],
        collapsedGroups: [],
        expandedCategories: [],
        collapsedCategories: [],
      }),
    )
    const user = userEvent.setup()
    renderShell({ marketing_campaigns: ['list'] })

    const sidebar = screen.getByRole('complementary')
    const navigation = sidebar.querySelector<HTMLElement>('nav[aria-label="Main navigation"]')
    expect(navigation).not.toBeNull()

    expect(
      within(sidebar).queryByRole('button', { name: 'Focus Favorites' }),
    ).not.toBeInTheDocument()
    expect(within(sidebar).queryByRole('button', { name: 'Focus My Work' })).not.toBeInTheDocument()

    const marketingIcon = within(sidebar).getByRole('button', { name: 'Marketing module' })
    await user.click(marketingIcon)

    const marketingHeading = sidebar.querySelector<HTMLElement>(
      '[data-sidebar-focus="module-Marketing"]',
    )
    expect(marketingHeading).not.toBeNull()
    if (!marketingHeading) throw new Error('Expected the Marketing module heading')
    await waitFor(() => expect(marketingHeading).toHaveFocus())
    expect(within(sidebar).getByRole('link', { name: 'Command centre' })).toBeInTheDocument()
    expect(
      JSON.parse(localStorage.getItem('bomach.sidebar.preferences.v2') ?? '{}').collapsed,
    ).toBe(false)
  })

  it('keeps expanded navigation options in view instead of recentering the active route', async () => {
    routerMocks.pathname = '/hr/monthly-scorecard'
    localStorage.setItem(
      'bomach.sidebar.preferences.v2',
      JSON.stringify({
        collapsed: false,
        expandedGroups: ['Dashboard', 'Company'],
        collapsedGroups: [],
        expandedCategories: ['my-work-output'],
        collapsedCategories: ['company-governance'],
        pinnedPaths: [],
      }),
    )
    const user = userEvent.setup()
    renderShell({ monthly_scorecards: ['view_own'], audit_logs: ['list'] })
    await user.click(screen.getByRole('button', { name: 'Open navigation menu' }))

    const drawer = screen.getByRole('dialog', { name: 'Workspace navigation' })
    const navigation = drawer.querySelector<HTMLElement>('nav[aria-label="Main navigation"]')
    const activeRow = within(drawer)
      .getByRole('link', { name: 'My Scorecard' })
      .closest<HTMLElement>('.nav-row')
    expect(navigation).not.toBeNull()
    expect(activeRow).not.toBeNull()
    if (!navigation || !activeRow) throw new Error('Expected the drawer navigation and active row')

    await user.click(within(drawer).getByRole('button', { name: 'Company module' }))

    Object.defineProperty(navigation, 'clientHeight', { configurable: true, value: 240 })
    vi.spyOn(navigation, 'getBoundingClientRect').mockReturnValue({
      top: 100,
      bottom: 340,
      height: 240,
    } as DOMRect)
    vi.spyOn(activeRow, 'getBoundingClientRect').mockReturnValue({
      top: 120,
      bottom: 160,
      height: 40,
    } as DOMRect)
    navigation.scrollTop = 700

    const subgroup = within(drawer).getByRole('button', {
      name: 'Governance & oversight navigation subgroup',
    })
    await user.click(subgroup)

    expect(subgroup).toHaveAttribute('aria-expanded', 'true')
    expect(within(drawer).getByRole('link', { name: 'Audit Log' })).toBeInTheDocument()
    expect(navigation.scrollTop).toBe(700)
  })

  it('lets the My Work category collapse and remembers the choice', async () => {
    const user = userEvent.setup()
    renderShell({ employees: ['list'] })
    const category = screen.getByRole('button', { name: 'My account navigation subgroup' })

    expect(category).toHaveAttribute('aria-expanded', 'true')
    await user.click(category)

    expect(screen.getByRole('button', { name: 'My account navigation subgroup' })).toHaveAttribute(
      'aria-expanded',
      'false',
    )
    expect(screen.getByRole('link', { name: 'Bomach OS home' })).toHaveAttribute(
      'href',
      '/dashboard',
    )
    expect(screen.queryByRole('link', { name: 'My profile' })).not.toBeInTheDocument()
    await waitFor(() =>
      expect(
        JSON.parse(localStorage.getItem('bomach.sidebar.preferences.v2') ?? '{}')
          .collapsedCategories,
      ).toContain('my-work-account'),
    )
  })

  it('opens the mobile drawer, traps focus, and closes it with Escape restoring focus', async () => {
    const user = userEvent.setup()
    renderShell({ employees: ['list'] })
    const trigger = screen.getByRole('button', { name: 'Open navigation menu' })

    await user.click(trigger)
    const drawer = screen.getByRole('dialog', { name: 'Workspace navigation' })
    const close = within(drawer).getByRole('button', { name: 'Close navigation menu' })
    await waitFor(() => expect(close).toHaveFocus())
    expect(document.body.style.overflow).toBe('hidden')
    fireEvent.keyDown(close, { key: 'Tab', shiftKey: true })
    const focusable = drawer.querySelectorAll<HTMLElement>(
      'a[href], button:not([disabled]), input:not([disabled])',
    )
    expect(document.activeElement).toBe(focusable[focusable.length - 1])
    fireEvent.keyDown(drawer, { key: 'Escape' })

    await waitFor(() =>
      expect(
        screen.queryByRole('dialog', { name: 'Workspace navigation' }),
      ).not.toBeInTheDocument(),
    )
    expect(document.body.style.overflow).toBe('')
    expect(trigger).toHaveFocus()

    await user.click(trigger)
    const backdrop = screen.getAllByRole('button', { name: 'Close navigation menu' })[0]!
    await user.click(backdrop)
    await waitFor(() =>
      expect(
        screen.queryByRole('dialog', { name: 'Workspace navigation' }),
      ).not.toBeInTheDocument(),
    )
    expect(trigger).toHaveFocus()
  })

  it('keeps the mobile drawer open for area selection and closes after a destination is chosen', async () => {
    const user = userEvent.setup()
    renderShell({ employees: ['list'], marketing_campaigns: ['list'] })
    await user.click(screen.getByRole('button', { name: 'Open navigation menu' }))

    const drawer = screen.getByRole('dialog', { name: 'Workspace navigation' })
    await user.click(within(drawer).getByRole('button', { name: 'Marketing module' }))

    expect(screen.getByRole('dialog', { name: 'Workspace navigation' })).toBeInTheDocument()
    const destination = within(drawer).getByRole('link', { name: 'Command centre' })
    await user.click(destination)
    expect(screen.queryByRole('dialog', { name: 'Workspace navigation' })).not.toBeInTheDocument()
  })

  it('shows a permission-aware notification center and marks items read', async () => {
    const user = userEvent.setup()
    notificationMocks.list.mockResolvedValue({ items: [notification()], count: 1 })
    notificationMocks.stats.mockResolvedValue({ unread_count: 1 })
    renderShell({
      employees: ['list'],
      notifications: ['view', 'list', 'mark_read', 'mark_all_read'],
      leave_requests: ['list'],
    })

    const trigger = await screen.findByRole('button', { name: 'Notifications, 1 unread' })
    await user.click(trigger)
    expect(await screen.findByText('Leave request needs review')).toBeInTheDocument()

    const viewAll = screen.getByRole('button', { name: 'View all notifications' })
    expect(viewAll).toHaveClass('min-h-11', 'w-full')
    await user.click(viewAll)
    expect(routerMocks.navigate).toHaveBeenCalledWith({
      to: '/notifications',
      search: { filter: 'all' },
    })

    await user.click(trigger)
    const unreadFilter = screen.getByRole('button', { name: 'unread' })
    expect(unreadFilter).toHaveClass('min-h-10', 'min-w-10')
    const markRead = screen.getByRole('button', {
      name: 'Mark Leave request needs review as read',
    })
    expect(markRead).toHaveClass('size-10')
    await user.click(markRead)

    await waitFor(() =>
      expect(notificationApi.markRead).toHaveBeenCalledWith(81, expect.anything()),
    )
    expect(notificationApi.list).toHaveBeenCalledWith(
      expect.objectContaining({ limit: 8, offset: 0 }),
    )
  })

  it('opens a notification directly from the bell preview without using View all', async () => {
    const user = userEvent.setup()
    notificationMocks.list.mockResolvedValue({ items: [notification()], count: 1 })
    notificationMocks.stats.mockResolvedValue({ unread_count: 1 })
    renderShell({
      employees: ['list'],
      notifications: ['view', 'list', 'mark_read'],
    })

    await user.click(await screen.findByRole('button', { name: 'Notifications' }))
    await user.click(
      await screen.findByRole('button', {
        name: 'View notification: Leave request needs review',
      }),
    )

    expect(routerMocks.navigate).toHaveBeenCalledWith({
      to: '/notifications/$notificationId',
      params: { notificationId: '81' },
      search: { filter: 'all' },
    })
  })

  it('uses the authorized related destination when detail permission is missing', async () => {
    const user = userEvent.setup()
    notificationMocks.list.mockResolvedValue({ items: [notification()], count: 1 })
    notificationMocks.stats.mockResolvedValue({ unread_count: 1 })
    renderShell({
      employees: ['list'],
      notifications: ['list', 'mark_read'],
      leave_requests: ['view_own'],
    })

    await user.click(await screen.findByRole('button', { name: 'Notifications' }))
    await user.click(
      await screen.findByRole('button', {
        name: 'Open leave request: Leave request needs review',
      }),
    )

    await waitFor(() =>
      expect(routerMocks.navigate).toHaveBeenCalledWith(
        expect.objectContaining({ to: '/hr/leaves/81' }),
      ),
    )
  })

  it('offers the named destination beside notification details in the bell preview', async () => {
    const user = userEvent.setup()
    notificationMocks.list.mockResolvedValue({ items: [notification()], count: 1 })
    notificationMocks.stats.mockResolvedValue({ unread_count: 1 })
    renderShell({
      employees: ['list'],
      notifications: ['view', 'list', 'mark_read'],
      leave_requests: ['view_own'],
    })

    await user.click(await screen.findByRole('button', { name: 'Notifications, 1 unread' }))
    await user.click(
      await screen.findByRole('button', {
        name: 'Open leave request: Leave request needs review',
      }),
    )

    await waitFor(() =>
      expect(routerMocks.navigate).toHaveBeenCalledWith(
        expect.objectContaining({ to: '/hr/leaves/81' }),
      ),
    )
  })

  it('does not report zero unread notifications when the count request fails', async () => {
    const user = userEvent.setup()
    notificationMocks.stats.mockRejectedValue(new Error('Count unavailable'))
    renderShell({
      employees: ['list'],
      notifications: ['view', 'list'],
    })

    await user.click(await screen.findByRole('button', { name: 'Notifications' }))

    expect(await screen.findByText('Unread count unavailable')).toBeInTheDocument()
    expect(screen.queryByText('You are all caught up')).not.toBeInTheDocument()
  })

  it('hides notifications when the account cannot list them', () => {
    renderShell({ employees: ['list'] })
    expect(screen.queryByRole('button', { name: /^Notifications/ })).not.toBeInTheDocument()
  })

  it('opens account details and requires confirmation before signing out', async () => {
    const user = userEvent.setup()
    const { queryClient } = renderShell({ employees: ['list'] })
    queryClient.setQueryData(['private'], { value: 1 })

    await user.click(screen.getByRole('button', { name: 'Open profile for Staff User' }))
    expect(screen.getByRole('dialog', { name: 'Your profile' })).toBeInTheDocument()
    expect(
      within(screen.getByRole('dialog', { name: 'Your profile' })).getByRole('link', {
        name: 'View full profile',
      }),
    ).toHaveAttribute('href', '/dashboard/my-profile')
    expect(
      within(screen.getByRole('dialog', { name: 'Your profile' })).queryByText(
        'Two-factor authentication',
      ),
    ).not.toBeInTheDocument()
    await user.click(
      within(screen.getByRole('dialog', { name: 'Your profile' })).getByRole('button', {
        name: 'Sign out',
      }),
    )
    const confirm = screen.getByRole('dialog', { name: 'Sign out of Bomach OS?' })
    expect(confirm).toBeInTheDocument()
    await user.click(within(confirm).getByRole('button', { name: 'Sign out' }))

    await waitFor(() => expect(authApi.logout).toHaveBeenCalledOnce())
    expect(queryClient.getQueryData(['private'])).toBeUndefined()
    expect(routerMocks.navigate).toHaveBeenCalledWith({ to: '/login' })
  })
})
