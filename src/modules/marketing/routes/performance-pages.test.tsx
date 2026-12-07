import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
} from '@tanstack/react-router'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createElement, type ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { AUTH_SESSION_QUERY_KEY, type AuthenticatedSession } from '@/shared/auth/session'
import { ToastProvider } from '@/shared/feedback/toast-provider'
import {
  marketingPerformanceApi,
  type MarketingAnalyticsResponse,
  type RevenueForecastResponse,
  type RevenueObjectiveDto,
} from '../features/performance/performance.api'
import {
  validateMarketingAnalyticsSearch,
  validateMarketingForecastSearch,
  validateMarketingTargetsSearch,
} from '../features/performance/performance.search'
import { MarketingAnalyticsReportsPage } from './analytics-reports-page'
import { MarketingRevenueForecastPage } from './revenue-forecast-page'
import { MarketingTargetsProgressPage } from './targets-progress-page'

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

const objective: RevenueObjectiveDto = {
  id: 8,
  title: 'Grow qualified pipeline',
  description: 'Improve the volume of qualified opportunities.',
  period_start: '2026-12-01',
  period_end: '2026-12-31',
  lifecycle_status: 'active',
  track_status: 'at_risk',
  progress_percentage: '62.00',
  key_results: [
    {
      id: 4,
      title: 'Qualified leads',
      target_value: '0.00',
      actual_value: '0.00',
      effective_target_value: '50.00',
      effective_actual_value: '30.00',
      unit: 'leads',
      progress_mode: 'employee_target',
      weight: '1.00',
      track_status: 'at_risk',
      progress_percentage: '60.00',
    },
  ],
}

const noTargetForecast: RevenueForecastResponse = {
  period: { start: '2026-12-01', end: '2026-12-04' },
  hero: {
    weighted_forecast: '4200000.00',
    base_weighted_forecast: '4200000.00',
    target: null,
    display_target: null,
    target_gap: null,
    display_target_gap: null,
    progress_percentage: null,
    scenario: 'base',
    scenario_label: 'Base case',
    target_scope: 'active employee revenue targets in permitted scope',
  },
  kpi_cards: [
    {
      key: 'unweighted_pipeline',
      label: 'Unweighted pipeline',
      value: '5000000',
      display_value: '₦5M',
      foot: 'Active',
    },
    {
      key: 'pipeline_coverage',
      label: 'Pipeline coverage',
      value: null,
      display_value: '—',
      foot: 'Unavailable',
    },
    {
      key: 'forecast_confidence',
      label: 'Forecast confidence',
      value: '75',
      display_value: '75%',
      foot: 'Supported controls',
    },
    {
      key: 'target_gap',
      label: 'Target gap',
      value: null,
      display_value: 'No target set',
      foot: 'Set a target',
    },
  ],
  quality_controls: [],
  division_rows: [],
  scenario_options: [
    { key: 'conservative', label: 'Conservative', description: 'Lower estimate.', active: false },
    { key: 'base', label: 'Base case', description: 'Current weights.', active: true },
    { key: 'stretch', label: 'Stretch', description: 'Higher estimate.', active: false },
  ],
  methodology: { source_label: 'Lead-derived forecast' },
}

const analytics: MarketingAnalyticsResponse = {
  period: { start: '2026-11-28', end: '2026-12-04' },
  overview: {
    leads_this_period: 3,
    revenue_closed: '2500000.00',
    avg_deal_value: '2500000.00',
    won_deal_count: 1,
    client_score: null,
    client_score_status: 'unavailable',
    leads_by_source: [{ label: 'Website', count: 3, percentage: 100 }],
    leads_by_division: [{ label: 'Real Estate', count: 3, percentage: 100 }],
    weekly_content_output: [],
    target_vs_actual: [],
  },
  lead_analytics: {
    new_leads: 2,
    contacted: 1,
    contacted_pct: 33.3,
    sla_overdue: 1,
    won: 1,
    source_breakdown: [],
  },
  content_analytics: {
    planned: 0,
    published: 0,
    compliance_pct: 0,
    top_platform: null,
    platforms: [],
    by_format: [],
  },
  revenue: {
    total_closed: '2500000.00',
    target: null,
    target_actual_from_reports: '0.00',
    achievement_pct: null,
    deals_closed: 1,
    by_division: [],
  },
  team_scorecard: [],
  campaign_summary: {
    total_campaigns: 1,
    active_campaigns: 1,
    total_budget: '1000000.00',
    total_spend: '200000.00',
    attributed_leads: 1,
    won_revenue: '2500000.00',
    estimated_cpl: '200000.00',
    stored_impressions: 4000,
  },
  data_notes: ['Revenue is estimated from won lead values.'],
}

function renderPage(
  path: '/marketing/okrs' | '/marketing/forecast' | '/marketing/analytics',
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
  const okrsRoute = createRoute({
    getParentRoute: () => protectedRoute,
    path: '/marketing/okrs',
    validateSearch: validateMarketingTargetsSearch,
    component: MarketingTargetsProgressPage,
  })
  const forecastRoute = createRoute({
    getParentRoute: () => protectedRoute,
    path: '/marketing/forecast',
    validateSearch: validateMarketingForecastSearch,
    component: MarketingRevenueForecastPage,
  })
  const analyticsRoute = createRoute({
    getParentRoute: () => protectedRoute,
    path: '/marketing/analytics',
    validateSearch: validateMarketingAnalyticsSearch,
    component: MarketingAnalyticsReportsPage,
  })
  const router = createRouter({
    routeTree: rootRoute.addChildren([
      protectedRoute.addChildren([okrsRoute, forecastRoute, analyticsRoute]),
    ]),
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

describe('Marketing performance pages', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    vi.spyOn(marketingPerformanceApi, 'objectives').mockResolvedValue({ objectives: [objective] })
    vi.spyOn(marketingPerformanceApi, 'createObjective').mockResolvedValue(objective)
    vi.spyOn(marketingPerformanceApi, 'updateObjective').mockResolvedValue(objective)
    vi.spyOn(marketingPerformanceApi, 'createKeyResult').mockResolvedValue(objective.key_results[0])
    vi.spyOn(marketingPerformanceApi, 'updateKeyResult').mockResolvedValue(objective.key_results[0])
    vi.spyOn(marketingPerformanceApi, 'forecast').mockResolvedValue(noTargetForecast)
    vi.spyOn(marketingPerformanceApi, 'exportForecast').mockResolvedValue({
      data: 'Scenario,Base case',
      headers: new Headers({ 'content-disposition': 'attachment; filename="revenue.csv"' }),
    })
    vi.spyOn(marketingPerformanceApi, 'analytics').mockResolvedValue(analytics)
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('loads revenue objectives and preserves linked HR progress while editing metadata', async () => {
    const user = userEvent.setup()
    renderPage('/marketing/okrs', { revenue_execution: ['view', 'update'] })

    await waitFor(() => expect(marketingPerformanceApi.objectives).toHaveBeenCalled())
    expect(
      await screen.findByRole('heading', { name: 'Grow qualified pipeline' }),
    ).toBeInTheDocument()
    expect(screen.getByText('30 leads of 50 leads')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Edit Qualified leads' }))
    const dialog = await screen.findByRole('dialog', { name: 'Edit key result' })
    const title = within(dialog).getByRole('textbox', { name: /Key result/ })
    await user.clear(title)
    await user.type(title, 'Qualified opportunities')
    await user.clear(within(dialog).getByRole('spinbutton', { name: /Objective weight/ }))
    await user.type(within(dialog).getByRole('spinbutton', { name: /Objective weight/ }), '2')
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }))

    await waitFor(() =>
      expect(marketingPerformanceApi.updateKeyResult).toHaveBeenCalledWith(4, {
        title: 'Qualified opportunities',
        weight: 2,
      }),
    )
    expect(await screen.findByRole('status')).toHaveTextContent('Key result updated.')
  })

  it('validates and creates an objective with its selected date range', async () => {
    const user = userEvent.setup()
    renderPage('/marketing/okrs', { revenue_execution: ['view', 'create'] })

    await screen.findByRole('heading', { name: 'Targets & progress' })
    await user.click(screen.getAllByRole('button', { name: 'Create objective' })[0])
    const dialog = await screen.findByRole('dialog', { name: 'Create revenue objective' })
    await user.click(within(dialog).getByRole('button', { name: 'Create objective' }))
    expect(within(dialog).getByText('Enter an objective title.')).toBeInTheDocument()
    expect(within(dialog).getByText('Choose a valid start date.')).toBeInTheDocument()
    expect(marketingPerformanceApi.createObjective).not.toHaveBeenCalled()

    await user.type(
      within(dialog).getByRole('textbox', { name: 'Objective title' }),
      'QA revenue growth',
    )
    await user.type(
      within(dialog).getByRole('textbox', { name: 'Description' }),
      'Synthetic objective date-range check.',
    )
    const now = new Date()
    const startDate = new Date(now.getFullYear(), now.getMonth(), 1)
    const endDate = new Date(now.getFullYear(), now.getMonth() + 1, 0)
    const dateValue = (date: Date) =>
      `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
    const dateTriggers = dialog.querySelectorAll<HTMLButtonElement>(
      'button[aria-haspopup="dialog"]',
    )

    fireEvent.click(dateTriggers[0])
    fireEvent.click(
      document.querySelector<HTMLButtonElement>(`[data-date="${dateValue(startDate)}"]`)!,
    )
    fireEvent.click(dateTriggers[1])
    fireEvent.click(
      document.querySelector<HTMLButtonElement>(`[data-date="${dateValue(endDate)}"]`)!,
    )
    await user.click(within(dialog).getByRole('button', { name: 'Create objective' }))

    await waitFor(() =>
      expect(marketingPerformanceApi.createObjective).toHaveBeenCalledWith({
        title: 'QA revenue growth',
        description: 'Synthetic objective date-range check.',
        period_start: dateValue(startDate),
        period_end: dateValue(endDate),
        status: 'active',
      }),
    )
  })

  it('shows an honest no-target forecast and exports the current CSV', async () => {
    const user = userEvent.setup()
    const createObjectURL = vi.fn((blob: Blob) => {
      expect(blob).toBeInstanceOf(Blob)
      return 'blob:forecast'
    })
    const revokeObjectURL = vi.fn()
    vi.stubGlobal('URL', {
      createObjectURL,
      revokeObjectURL,
    })
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      expect(this.download).toBe('revenue.csv')
      expect(this.href).toBe('blob:forecast')
    })
    renderPage('/marketing/forecast', { revenue_execution: ['view'] })

    expect(await screen.findByText('No target set')).toBeInTheDocument()
    expect(
      screen.getByText(
        'Selected dates set the target period. Pipeline values show active opportunities as of today, regardless of expected close date.',
      ),
    ).toBeInTheDocument()
    expect(
      screen.getByText('Set a revenue target for this period to see coverage and remaining gap.'),
    ).toBeInTheDocument()
    expect(
      screen.getByText('From active revenue targets that overlap the selected dates.'),
    ).toBeInTheDocument()
    await user.click(screen.getByText('How this forecast is calculated'))
    expect(
      screen.getByText(/The selected dates determine which revenue targets are shown\./),
    ).toBeInTheDocument()
    expect(
      screen.getByText(/Weighted opportunity values are estimates, not cash received\./),
    ).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Export forecast as CSV' }))
    await waitFor(() => expect(marketingPerformanceApi.exportForecast).toHaveBeenCalled())
    expect(click).toHaveBeenCalled()
    expect(createObjectURL).toHaveBeenCalledTimes(1)
    const csvBlob = createObjectURL.mock.calls[0]?.[0]
    expect(csvBlob).toBeInstanceOf(Blob)
    expect(csvBlob?.type).toBe('text/csv;charset=utf-8')
    expect(await csvBlob?.text()).toBe('Scenario,Base case')
    expect(await screen.findByRole('status')).toHaveTextContent('Forecast CSV downloaded.')
  })

  it('switches analytics report tabs without issuing a separate invented export', async () => {
    const user = userEvent.setup()
    renderPage('/marketing/analytics', { marketing_dashboard: ['view'] })

    expect(await screen.findByText('Leads captured')).toBeInTheDocument()
    expect(screen.getByText('1 campaign overlaps this period.')).toBeInTheDocument()
    const leadTab = screen.getByRole('tab', { name: 'Lead analytics' })
    await user.click(leadTab)
    await waitFor(() => expect(leadTab).toHaveAttribute('aria-selected', 'true'))
    expect(await screen.findByText('New leads')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /export/i })).not.toBeInTheDocument()

    const revenueTab = screen.getByRole('tab', { name: 'Revenue' })
    await user.click(revenueTab)
    await waitFor(() => expect(revenueTab).toHaveAttribute('aria-selected', 'true'))
    expect(screen.getByText('No target set')).toBeInTheDocument()
    expect(
      screen.getByText('A revenue target is needed to calculate achievement.'),
    ).toBeInTheDocument()
    expect(screen.queryByText(/reporting service|this API|backend/i)).not.toBeInTheDocument()
    expect(
      screen.queryByText(/employee targets and HR workflows stay in My Work/i),
    ).not.toBeInTheDocument()
    expect(marketingPerformanceApi.analytics).toHaveBeenCalledTimes(1)
  })

  it('does not report zero publishing compliance when no content was planned', async () => {
    const user = userEvent.setup()
    const firstRender = renderPage('/marketing/analytics', { marketing_dashboard: ['view'] })
    expect(await screen.findByText('Leads captured')).toBeInTheDocument()
    const contentTab = screen.getByRole('tab', { name: 'Content analytics' })
    await user.click(contentTab)
    await waitFor(() => expect(contentTab).toHaveAttribute('aria-selected', 'true'))

    const complianceMetric = screen.getByText('Publishing compliance').parentElement?.parentElement
    expect(complianceMetric).toHaveTextContent('—')
    expect(complianceMetric).not.toHaveTextContent('0%')
    expect(complianceMetric).toHaveTextContent('No planned items to assess.')

    firstRender.unmount()
    vi.spyOn(marketingPerformanceApi, 'analytics').mockResolvedValue({
      ...analytics,
      content_analytics: {
        ...analytics.content_analytics,
        planned: 4,
        published: 3,
        compliance_pct: 75,
      },
    })
    const secondRender = renderPage('/marketing/analytics', { marketing_dashboard: ['view'] })
    expect(await screen.findByText('Leads captured')).toBeInTheDocument()
    const populatedContentTab = screen.getByRole('tab', { name: 'Content analytics' })
    await user.click(populatedContentTab)
    await waitFor(() => expect(populatedContentTab).toHaveAttribute('aria-selected', 'true'))
    const populatedMetric = screen.getByText('Publishing compliance').parentElement?.parentElement
    expect(populatedMetric).toHaveTextContent('75%')
    expect(populatedMetric).toHaveTextContent('Published divided by planned calendar items.')
    secondRender.unmount()
  })

  it('does not request or reveal objectives without revenue execution view permission', async () => {
    renderPage('/marketing/okrs', { marketing_dashboard: ['view'] })

    expect(await screen.findByText('Revenue objectives are unavailable')).toBeInTheDocument()
    expect(marketingPerformanceApi.objectives).not.toHaveBeenCalled()
    expect(screen.queryByRole('button', { name: 'Create objective' })).not.toBeInTheDocument()
  })
})
