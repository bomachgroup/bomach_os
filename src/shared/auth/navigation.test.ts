import { describe, expect, it } from 'vitest'

import {
  canVisitDestination,
  NAVIGATION_CATEGORIES,
  NAVIGATION_SECTIONS,
  PROTECTED_DESTINATIONS,
  sidebarDestinationsFor,
  type ProtectedDestination,
} from '@/app/navigation/route-manifest'
import {
  isMarketingWorkspaceHref,
  isServicesWorkspaceHref,
  marketingRootRedirectHref,
  resolvePostLoginTarget,
  resolveWorkspaceEntryTarget,
  safeInternalTarget,
} from './navigation'
import { saveWorkspaceLocation } from './workspace-memory'
import type { AuthenticatedSession } from './session'

const origin = 'https://os.example.com'

describe('workspace deep links', () => {
  it('recognizes Marketing routes under the shared application host', () => {
    expect(isMarketingWorkspaceHref('/marketing/campaigns?status=active')).toBe(true)
    expect(isMarketingWorkspaceHref('/company/branch')).toBe(false)
  })

  it('preserves search and hash when redirecting the Marketing root', () => {
    expect(marketingRootRedirectHref({ searchStr: '?campaign=spring', hash: 'contact' })).toBe(
      '/marketing/dashboard?campaign=spring#contact',
    )
    expect(marketingRootRedirectHref({ searchStr: '', hash: '' })).toBe('/marketing/dashboard')
  })
})
const destinations: ProtectedDestination[] = [
  {
    path: '/dashboard',
    title: 'Overview',
    section: 'Workspace',
    group: 'Dashboard',
    requiredPermissions: [],
    visibleResources: ['employees'],
    inSidebar: true,
    icon: 'home',
    order: 0,
  },
  {
    path: '/company/roles/$roleId',
    title: 'Role details',
    section: 'Workspace',
    group: 'Company',
    requiredPermissions: [{ resource: 'roles', action: 'list' }],
    visibleResources: [],
    inSidebar: false,
    icon: 'shield',
    order: 1,
  },
  {
    path: '/hr/employees',
    title: 'Employees',
    section: 'People',
    group: 'HR/Admin',
    requiredPermissions: [{ resource: 'employees', action: 'list' }],
    visibleResources: ['employees'],
    inSidebar: true,
    icon: 'people',
    order: 2,
  },
]

function session(permissions: Record<string, string[]>): AuthenticatedSession {
  return {
    user: {
      id: 7,
      email: 'person@example.com',
      username: 'person',
      is_verified: true,
      created_at: '2026-01-01T00:00:00Z',
      role: null,
      permissions: {},
    },
    employee: {
      user_id: 7,
      employee_id: 'EMP-7',
      username: 'person',
      email: 'person@example.com',
      first_name: 'A',
      last_name: 'Person',
    },
    roles: [],
    permissions,
  }
}

describe('auth navigation', () => {
  it('recognizes the same-origin Services path as a cross-application destination', () => {
    expect(isServicesWorkspaceHref('/services/app/calculator-library')).toBe(true)
    expect(isServicesWorkspaceHref('/services?tab=home')).toBe(true)
    expect(isServicesWorkspaceHref('/hr/employees')).toBe(false)
    expect(isServicesWorkspaceHref('/services-admin')).toBe(false)
  })

  it('registers sidebar destinations and exposes the Company and HR dashboards first', () => {
    const sidebar = PROTECTED_DESTINATIONS.filter((destination) => destination.inSidebar)
    expect(sidebar).toHaveLength(77)
    expect(sidebar.filter((destination) => destination.group === 'Dashboard')).toHaveLength(11)
    expect(sidebar.filter((destination) => destination.group === 'Company')).toHaveLength(15)
    expect(sidebar.filter((destination) => destination.group === 'HR/Admin')).toHaveLength(16)
    expect(sidebar.filter((destination) => destination.group === 'Marketing & Sales')).toHaveLength(
      27,
    )
    expect(NAVIGATION_SECTIONS).toEqual([
      'Workspace',
      'People',
      'Operations',
      'Revenue',
      'Insights',
    ])
    expect(
      sidebar
        .filter((destination) => destination.group === 'Marketing & Sales')
        .every((destination) => destination.section === 'Revenue'),
    ).toBe(true)
    expect(sidebar.filter((destination) => destination.group === 'Operations')).toHaveLength(8)
    expect(sidebar.find((destination) => destination.path === '/company/overview')?.order).toBe(9)
    expect(sidebar.find((destination) => destination.path === '/hr')?.order).toBe(29)
    expect(
      PROTECTED_DESTINATIONS.some((destination) => destination.path === '/employee/directory'),
    ).toBe(true)
    expect(
      PROTECTED_DESTINATIONS.some((destination) => destination.path === '/company/roles/$roleId'),
    ).toBe(true)
    expect(sidebar.some((destination) => destination.path === '/company/partners')).toBe(true)
    expect(sidebar.some((destination) => destination.path === '/marketing/campaigns')).toBe(true)
    expect(
      sidebar
        .filter((destination) =>
          ['/company/compliance', '/company/audit-log'].includes(destination.path),
        )
        .every(
          (destination) =>
            destination.group === 'Company' &&
            destination.navigationCategory === 'company-governance',
        ),
    ).toBe(true)
    expect(sidebar.some((destination) => destination.path === '/marketing/funnel-audit')).toBe(
      false,
    )
    expect(
      PROTECTED_DESTINATIONS.find((destination) => destination.path === '/company/knowledge-base')
        ?.inSidebar,
    ).toBe(false)
  })

  it('groups every Marketing sidebar route by the current work its page supports', () => {
    const marketingGroups = [
      {
        id: 'revenue-overview',
        label: 'Overview & performance',
        paths: [
          '/marketing/dashboard',
          '/marketing/okrs',
          '/marketing/forecast',
          '/marketing/analytics',
        ],
      },
      {
        id: 'revenue-leads',
        label: 'Leads & pipeline',
        paths: [
          '/marketing/lead-journal',
          '/marketing/lead-control',
          '/marketing/pipeline',
          '/marketing/new-lead',
        ],
      },
      {
        id: 'revenue-execution',
        label: 'Revenue execution',
        paths: [
          '/marketing/revenue-command',
          '/marketing/daily-execution',
          '/marketing/turnaround',
        ],
      },
      {
        id: 'revenue-campaigns-content',
        label: 'Campaigns & content',
        paths: [
          '/marketing/campaigns',
          '/marketing/calendar',
          '/marketing/media',
          '/marketing/content-studio',
          '/marketing/email-center',
        ],
      },
      {
        id: 'revenue-partner-placements',
        label: 'Partners & placements',
        paths: [
          '/marketing/partners',
          '/marketing/media-register',
          '/marketing/realtor-portal',
          '/marketing/partner-portal',
        ],
      },
      {
        id: 'revenue-customer-operations',
        label: 'Customer operations',
        paths: ['/marketing/support', '/marketing/handoff'],
      },
      {
        id: 'revenue-team-enablement',
        label: 'Team & enablement',
        paths: ['/marketing/team', '/marketing/playbooks', '/marketing/coaching'],
      },
      {
        id: 'revenue-approvals-cadence',
        label: 'Approvals & cadence',
        paths: ['/marketing/approvals', '/marketing/marketing-meetings'],
      },
    ] as const

    expect(NAVIGATION_CATEGORIES['Marketing & Sales']).toEqual(
      marketingGroups.map(({ id, label }) => ({ id, label })),
    )

    for (const group of marketingGroups) {
      for (const path of group.paths) {
        expect(
          PROTECTED_DESTINATIONS.find((destination) => destination.path === path)
            ?.navigationCategory,
        ).toBe(group.id)
      }
    }

    expect(
      PROTECTED_DESTINATIONS.find((destination) => destination.path === '/marketing/leads-detail')
        ?.navigationCategory,
    ).toBe('revenue-leads')
    expect(
      PROTECTED_DESTINATIONS.find((destination) => destination.path === '/marketing/pipeline')
        ?.navigationLabel,
    ).toBe('CRM pipeline')
  })

  it('shows Revenue forecast only to users who can view revenue execution', () => {
    const forecast = PROTECTED_DESTINATIONS.find(
      (destination) => destination.path === '/marketing/forecast',
    )
    expect(forecast?.requiredPermissions).toEqual([
      { resource: 'revenue_execution', action: 'view' },
    ])
    expect(forecast?.visibleResources).toEqual(['revenue_execution'])

    expect(
      sidebarDestinationsFor({ revenue_execution: ['view'] }).some(
        (destination) => destination.path === '/marketing/forecast',
      ),
    ).toBe(true)
    expect(
      sidebarDestinationsFor({ revenue_execution: ['list'] }).some(
        (destination) => destination.path === '/marketing/forecast',
      ),
    ).toBe(false)
    expect(
      sidebarDestinationsFor({ budgets: ['list'] }).some(
        (destination) => destination.path === '/marketing/forecast',
      ),
    ).toBe(false)
  })

  it('keeps a safe same-origin deep link with its search and hash', () => {
    expect(safeInternalTarget('/hr/employees?status=active#list', origin)).toBe(
      '/hr/employees?status=active#list',
    )
  })

  it.each([
    'https://attacker.example/path',
    '//attacker.example/path',
    '\\\\attacker.example\\path',
    '/login',
    '/splash',
    'javascript:alert(1)',
  ])('rejects unsafe or non-protected return targets: %s', (target) => {
    expect(safeInternalTarget(target, origin)).toBeNull()
  })

  it('returns to a permitted parameterized route and preserves its query', () => {
    const loggedIn = session({ roles: ['list'] })
    expect(
      resolvePostLoginTarget('/company/roles/42?tab=permissions', loggedIn, destinations, origin),
    ).toBe('/company/roles/42?tab=permissions')
  })

  it('returns to a Services deep link only when the account can access a Services destination', () => {
    expect(
      resolvePostLoginTarget(
        '/services/app/quotations?status=draft',
        session({ quotes: ['list'] }),
        destinations,
        origin,
      ),
    ).toBe('/services/app/quotations?status=draft')

    expect(
      resolvePostLoginTarget(
        '/services/app/quotations',
        session({ employees: ['list'] }),
        destinations,
        origin,
      ),
    ).toBe('/dashboard')
  })

  it('returns to a Marketing deep link only when the account has a Marketing destination grant', () => {
    expect(
      resolvePostLoginTarget(
        '/marketing/campaigns?tab=active',
        session({ marketing_campaigns: ['list'] }),
      ),
    ).toBe('/marketing/campaigns?tab=active')
    expect(
      resolvePostLoginTarget('/marketing/campaigns', session({ hr_employees: ['list'] })),
    ).toBe('/dashboard')
  })

  it('restores the most recently visited app for the same signed-in user from the main entry', () => {
    window.localStorage.clear()
    saveWorkspaceLocation(7, 'services', '/app/calculator-library?tab=recent')

    expect(resolveWorkspaceEntryTarget(undefined, session({ dashboard: ['view'] }))).toBe(
      '/services/app/calculator-library?tab=recent',
    )
    expect(resolveWorkspaceEntryTarget(undefined, session({ employees: ['list'] }))).toBe(
      '/dashboard',
    )
    expect(resolveWorkspaceEntryTarget('/hr/employees', session({ employees: ['list'] }))).toBe(
      '/hr/employees',
    )
    window.localStorage.clear()
  })

  it('restores a remembered Marketing deep link only for a user with Marketing access', () => {
    window.localStorage.clear()
    saveWorkspaceLocation(7, 'marketing', '/marketing/campaigns?tab=active')
    expect(resolveWorkspaceEntryTarget(undefined, session({ marketing_campaigns: ['list'] }))).toBe(
      '/marketing/campaigns?tab=active',
    )
    expect(resolveWorkspaceEntryTarget(undefined, session({ hr_employees: ['list'] }))).toBe(
      '/dashboard',
    )
    window.localStorage.clear()
  })

  it('uses the first permitted destination when the requested one is forbidden', () => {
    const loggedIn = session({ employees: ['list'] })
    expect(resolvePostLoginTarget('/company/roles/42', loggedIn, destinations, origin)).toBe(
      '/dashboard',
    )
  })

  it('falls back to the first permitted in-scope destination and shows no access when none qualify', () => {
    expect(resolvePostLoginTarget('/hr/employees', session({}), destinations, origin)).toBe(
      '/dashboard',
    )
    expect(
      resolvePostLoginTarget(
        '/hr/employees',
        session({ employees: ['list'] }),
        destinations,
        origin,
      ),
    ).toBe('/hr/employees')
    expect(canVisitDestination(destinations[0]!, session({}).permissions)).toBe(true)
    expect(canVisitDestination(destinations[2]!, session({}).permissions)).toBe(false)
    expect(
      resolvePostLoginTarget('/company/roles/42', session({}), destinations.slice(1), origin),
    ).toBe('/no-access')
  })

  it('requires both role and reporting-line list access for the Org Chart', () => {
    const destination = PROTECTED_DESTINATIONS.find(({ path }) => path === '/company/org-chart')
    expect(destination).toBeDefined()
    expect(canVisitDestination(destination!, { roles: ['list'] })).toBe(false)
    expect(canVisitDestination(destination!, { role_reporting_lines: ['list'] })).toBe(false)
    expect(
      canVisitDestination(destination!, {
        roles: ['list'],
        role_reporting_lines: ['list'],
      }),
    ).toBe(true)
  })

  it('allows the Departments and Units route from either catalog list permission', () => {
    const destination = PROTECTED_DESTINATIONS.find(({ path }) => path === '/company/department')
    expect(destination).toBeDefined()
    expect(canVisitDestination(destination!, { departments: ['list'] })).toBe(true)
    expect(canVisitDestination(destination!, { department_units: ['list'] })).toBe(true)
    expect(canVisitDestination(destination!, {})).toBe(false)
  })

  it('places the employee-owned scorecard in My Work without changing its route access', () => {
    const destination = PROTECTED_DESTINATIONS.find(({ path }) => path === '/hr/monthly-scorecard')
    expect(destination).toMatchObject({
      path: '/hr/monthly-scorecard',
      title: 'Monthly Scorecard',
      navigationLabel: 'My Scorecard',
      section: 'Workspace',
      group: 'Dashboard',
      navigationCategory: 'my-work-output',
      requiredPermissions: [
        { resource: 'monthly_scorecards', action: 'view_own' },
        { resource: 'monthly_scorecards', action: 'view' },
      ],
    })
  })
})
