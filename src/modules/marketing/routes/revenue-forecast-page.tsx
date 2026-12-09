import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useNavigate, useSearch } from '@tanstack/react-router'
import {
  ArrowDownToLine,
  ChartNoAxesCombined,
  CircleCheck,
  CircleDollarSign,
  CircleHelp,
  Layers3,
  Target,
} from 'lucide-react'

import { authSessionQueryOptions, hasPermission } from '@/shared/auth/session'
import { presentError } from '@/shared/errors'
import { Alert } from '@/shared/ui/alert'
import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'
import { DatePickerField } from '@/shared/ui/date-picker-field'
import { DropdownSelect } from '@/shared/ui/dropdown-select'
import { EmptyState, ErrorState, Skeleton } from '@/shared/ui/feedback-states'
import { FormControl } from '@/shared/ui/form-control'
import { PageLayout } from '@/shared/ui/page-layout'
import { ResponsivePageActionLabel } from '@/shared/ui/page-header'
import { ProgressBar } from '@/shared/ui/progress-bar'

import {
  marketingPerformanceApi,
  type ForecastParams,
} from '../features/performance/performance.api'
import { marketingPerformanceQueries } from '../features/performance/performance.queries'
import type { MarketingForecastSearch } from '../features/performance/performance.search'
import { MarketingMetricCard } from '../shared/marketing-metric-card'

function localDate(value: Date): string {
  const year = value.getFullYear()
  const month = String(value.getMonth() + 1).padStart(2, '0')
  const day = String(value.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function currentPeriod(): { periodStart: string; periodEnd: string } {
  const now = new Date()
  return {
    periodStart: localDate(new Date(now.getFullYear(), now.getMonth(), 1)),
    periodEnd: localDate(now),
  }
}

function money(value: string | number | null | undefined): string {
  if (value === null || value === undefined || value === '') return '—'
  const amount = Number(value)
  return Number.isFinite(amount)
    ? new Intl.NumberFormat('en-NG', {
        style: 'currency',
        currency: 'NGN',
        maximumFractionDigits: 0,
      }).format(amount)
    : '—'
}

function percentage(value: string | number | null | undefined): string {
  if (value === null || value === undefined || value === '') return '—'
  const amount = Number(value)
  return Number.isFinite(amount) ? `${Math.round(amount)}%` : '—'
}

function scopeKey(permissions: Record<string, string[]>, employeeId: string): string {
  const permissionSignature = Object.entries(permissions)
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([resource, actions]) => `${resource}:${[...actions].sort().join(',')}`)
    .join('|')
  return `${employeeId}:${permissionSignature}`
}

function filenameFrom(headers: Headers): string {
  const disposition = headers.get('content-disposition') ?? ''
  const match = /filename\s*=\s*"?([^";]+)"?/i.exec(disposition)
  const candidate = match?.[1]?.trim()
  return candidate && /^[\w.-]+\.csv$/i.test(candidate) ? candidate : 'revenue-forecast.csv'
}

function forecastWeight(value: string | number): string {
  const weight = Number(value)
  return Number.isFinite(weight)
    ? new Intl.NumberFormat('en-NG', { style: 'percent', maximumFractionDigits: 0 }).format(weight)
    : '—'
}

function forecastLimitationCopy(value: string): string {
  const copy: Record<string, string> = {
    'This slice does not use the legacy Deal pipeline module.':
      'This forecast uses active revenue leads; records in the legacy deal pipeline are not included.',
    'Expected close dates are not tracked on revenue execution leads.':
      'Lead records do not include an expected close date, so active pipeline value is not limited to opportunities expected to close in this period.',
    'Decision-maker and close-date confidence controls are reported as unsupported.':
      'Decision-maker and close-date confidence are not included in the forecast calculation.',
    'Division-level target gaps are not calculated until targets are allocated by division.':
      'Division target gaps are available once revenue targets are allocated by division.',
  }
  return copy[value] ?? value
}

export function MarketingRevenueForecastPage() {
  const navigate = useNavigate()
  const search = useSearch({ from: '/_protected/marketing/forecast' }) as MarketingForecastSearch
  const sessionQuery = useQuery(authSessionQueryOptions())
  const session = sessionQuery.data
  const permissions = session?.permissions ?? {}
  const canView = Boolean(session && hasPermission(permissions, 'revenue_execution', 'view'))
  const userId = session?.user.id ?? 0
  const scope = scopeKey(permissions, session?.employee.employee_id ?? '')
  const current = currentPeriod()
  const periodStart = search.periodStart || current.periodStart
  const periodEnd = search.periodEnd || current.periodEnd
  const invalidRange = periodStart > periodEnd
  const params: ForecastParams = {
    period_start: periodStart,
    period_end: periodEnd,
    scenario: search.scenario,
  }
  const forecast = useQuery({
    ...marketingPerformanceQueries.forecast(userId, scope, params),
    enabled: canView && !invalidRange,
  })
  const [isExporting, setIsExporting] = useState(false)
  const [exportError, setExportError] = useState('')
  const [exportSuccess, setExportSuccess] = useState('')

  function updateSearch(patch: Partial<MarketingForecastSearch>) {
    setExportError('')
    setExportSuccess('')
    void navigate({
      to: '/marketing/forecast',
      search: (previous: MarketingForecastSearch) => ({ ...previous, ...patch }),
      resetScroll: false,
    })
  }

  async function exportCsv() {
    setIsExporting(true)
    setExportError('')
    setExportSuccess('')
    try {
      const { data, headers } = await marketingPerformanceApi.exportForecast(params)
      const blob = new Blob([data], { type: 'text/csv;charset=utf-8' })
      const url = URL.createObjectURL(blob)
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = filenameFrom(headers)
      document.body.append(anchor)
      anchor.click()
      anchor.remove()
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
      setExportSuccess('Forecast CSV downloaded.')
    } catch (error) {
      setExportError(presentError(error, 'form-submit').message)
    } finally {
      setIsExporting(false)
    }
  }

  const data = forecast.data
  const hero = data?.hero
  const targetExists =
    hero?.target !== null && hero?.target !== undefined && Number(hero.target) > 0
  const weighted = hero ? money(hero.weighted_forecast) : '—'
  const target = targetExists && hero ? money(hero.target) : 'No target set'
  const gap = targetExists && hero ? money(hero.target_gap) : '—'
  const coverage = data?.kpi_cards.find((card) => card.key === 'pipeline_coverage')
  const unweighted = data?.kpi_cards.find((card) => card.key === 'unweighted_pipeline')
  const confidence = data?.kpi_cards.find((card) => card.key === 'forecast_confidence')

  return (
    <PageLayout
      title="Revenue forecast"
      subtitle="Compare today’s active pipeline with the target for a selected period."
      leading={
        <ChartNoAxesCombined className="text-nav-area-marketing size-5" aria-hidden="true" />
      }
      actions={
        canView ? (
          <Button
            size="sm"
            onClick={() => void exportCsv()}
            isLoading={isExporting}
            aria-label="Export forecast as CSV"
            className="max-[480px]:text-caption max-[480px]:min-h-9 max-[480px]:px-3 max-[361px]:size-9 max-[361px]:px-0"
            leadingIcon={<ArrowDownToLine className="size-4" aria-hidden="true" />}
          >
            <ResponsivePageActionLabel full="Export CSV" compact="Export" />
          </Button>
        ) : undefined
      }
      actionsInline
    >
      <div className="space-y-5">
        {!session && sessionQuery.isError ? (
          <ErrorState
            title="Your access could not be checked"
            description="Retry loading your session before opening the revenue forecast."
            action={
              <Button variant="outline" onClick={() => void sessionQuery.refetch()}>
                Try again
              </Button>
            }
            error={sessionQuery.error}
          />
        ) : !session || sessionQuery.isPending ? (
          <div className="space-y-4">
            <Skeleton variant="card" />
            <Skeleton variant="card" />
          </div>
        ) : !canView ? (
          <ErrorState
            title="Revenue forecast is unavailable"
            description="Your role does not have permission to view revenue execution."
          />
        ) : (
          <>
            <Card className="tablet:p-5 space-y-4 p-4" elevation="sm">
              <div className="min-w-0">
                <p className="text-overline text-nav-area-marketing font-semibold">
                  Forecast period
                </p>
                <h2 className="text-h2 text-text-primary mt-1 font-semibold">Target dates</h2>
                <p className="text-body-sm text-text-secondary mt-1 max-w-3xl">
                  Selected dates set the target period. Pipeline values show active opportunities as
                  of today, regardless of expected close date.
                </p>
              </div>
              <div className="tablet:grid-cols-[minmax(0,0.8fr)_minmax(0,1fr)_minmax(0,1fr)] grid gap-3">
                <DropdownSelect
                  label="Scenario"
                  value={search.scenario}
                  options={[
                    { value: 'conservative', label: 'Conservative' },
                    { value: 'base', label: 'Base case' },
                    { value: 'stretch', label: 'Stretch' },
                  ]}
                  onChange={(scenario) =>
                    updateSearch({ scenario: scenario as MarketingForecastSearch['scenario'] })
                  }
                  className="w-full"
                />
                <FormControl
                  id="forecast-period-start"
                  label="Target period starts"
                  className="min-w-0"
                >
                  <DatePickerField
                    value={periodStart}
                    max={periodEnd || undefined}
                    clearable
                    onValueChange={(periodStart) => updateSearch({ periodStart })}
                  />
                </FormControl>
                <FormControl
                  id="forecast-period-end"
                  label="Target period ends"
                  className="min-w-0"
                >
                  <DatePickerField
                    value={periodEnd}
                    min={periodStart || undefined}
                    clearable
                    onValueChange={(periodEnd) => updateSearch({ periodEnd })}
                  />
                </FormControl>
              </div>
            </Card>

            {invalidRange ? (
              <Alert tone="danger" role="alert" title="Choose a valid target period">
                The start date must be on or before the end date.
              </Alert>
            ) : null}
            {exportError ? (
              <Alert tone="danger" role="alert" title="Forecast export failed">
                {exportError}
              </Alert>
            ) : null}
            {exportSuccess ? (
              <Alert tone="success" role="status">
                {exportSuccess}
              </Alert>
            ) : null}
            {forecast.isError && !data ? (
              <ErrorState
                title="Revenue forecast could not load"
                description="The forecast is unavailable right now. Retry to try again."
                error={forecast.error}
                action={
                  <Button variant="outline" onClick={() => void forecast.refetch()}>
                    Try again
                  </Button>
                }
              />
            ) : null}
            {forecast.isError && data ? (
              <Alert tone="warning" role="status" title="Showing saved forecast">
                The latest refresh failed. These figures may be out of date.{' '}
                <Button variant="ghost" size="sm" onClick={() => void forecast.refetch()}>
                  Retry
                </Button>
              </Alert>
            ) : null}
            {forecast.isPending && !invalidRange ? (
              <div className="space-y-4" aria-label="Loading revenue forecast" aria-busy="true">
                <Skeleton variant="card" />
                <div className="tablet:grid-cols-2 grid gap-3">
                  <Skeleton variant="card" />
                  <Skeleton variant="card" />
                </div>
                <Skeleton variant="card" />
              </div>
            ) : null}
            {data ? (
              <div className="space-y-5">
                {forecast.isFetching ? (
                  <p className="text-caption text-text-muted" role="status">
                    Updating forecast…
                  </p>
                ) : null}
                <Card
                  className="from-nav-area-marketing-soft/70 to-surface border-nav-area-marketing/20 tablet:p-6 min-w-0 bg-gradient-to-br p-4"
                  elevation="sm"
                >
                  <div className="tablet:grid-cols-[minmax(0,1fr)_minmax(17rem,0.75fr)] grid min-w-0 items-center gap-5">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-overline text-nav-area-marketing font-semibold">
                          Current active pipeline
                        </p>
                        <span className="rounded-pill bg-surface/80 text-text-secondary text-caption px-2.5 py-1 font-medium">
                          {hero?.scenario_label ?? 'Base case'}
                        </span>
                      </div>
                      <p className="text-h1 text-text-primary mt-2 font-semibold break-words tabular-nums">
                        {weighted}
                      </p>
                      <p className="text-body-sm text-text-secondary mt-1">
                        Weighted amount from active opportunities right now.
                      </p>
                    </div>
                    <div className="rounded-surface bg-surface/80 border border-white/70 p-4">
                      <p className="text-caption text-text-secondary">
                        Target for {data.period.start} – {data.period.end}
                      </p>
                      <p className="text-h2 text-text-primary mt-1 font-semibold break-words tabular-nums">
                        {target}
                      </p>
                      <p className="text-caption text-text-secondary mt-1">
                        From active revenue targets that overlap the selected dates.
                      </p>
                      {targetExists ? (
                        <>
                          <ProgressBar
                            className="mt-3"
                            label="Weighted pipeline against target"
                            value={Number(hero?.progress_percentage)}
                            valueText={`${percentage(hero?.progress_percentage)} of period target`}
                          />
                          <p className="text-caption text-text-secondary mt-2">
                            {percentage(hero?.progress_percentage)} of target · {gap} remaining
                          </p>
                        </>
                      ) : (
                        <p className="text-caption text-text-secondary mt-2">
                          Set a revenue target for this period to see coverage and remaining gap.
                        </p>
                      )}
                    </div>
                  </div>
                </Card>

                <div className="tablet:grid-cols-2 wide:grid-cols-4 grid min-w-0 gap-3">
                  <MarketingMetricCard
                    label="Unweighted pipeline"
                    value={unweighted?.display_value ?? '—'}
                    detail="Current value of active opportunities."
                    icon={<Layers3 className="size-5" aria-hidden="true" />}
                  />
                  <MarketingMetricCard
                    label="Pipeline coverage"
                    value={targetExists ? (coverage?.display_value ?? '—') : '—'}
                    detail={
                      targetExists
                        ? (coverage?.foot ?? 'Relative to the selected period target.')
                        : 'A period target is needed to calculate coverage.'
                    }
                    icon={<Target className="size-5" aria-hidden="true" />}
                  />
                  <MarketingMetricCard
                    label="Forecast confidence"
                    value={confidence?.display_value ?? '—'}
                    detail={confidence?.foot ?? 'Based on available pipeline details.'}
                    icon={<ChartNoAxesCombined className="size-5" aria-hidden="true" />}
                  />
                  <MarketingMetricCard
                    label="Target gap"
                    value={targetExists ? money(hero?.target_gap) : '—'}
                    detail={
                      targetExists
                        ? 'Additional weighted pipeline to meet the selected target.'
                        : 'A period target is needed to calculate the gap.'
                    }
                    icon={<CircleDollarSign className="size-5" aria-hidden="true" />}
                  />
                </div>

                <Card className="tablet:p-5 min-w-0 p-4" elevation="sm">
                  <div className="mb-4">
                    <h2 className="text-h2 text-text-primary font-semibold">Forecast quality</h2>
                    <p className="text-body-sm text-text-secondary mt-1">
                      Checks show which forecast inputs are present in the current pipeline.
                    </p>
                  </div>
                  {data.quality_controls.length ? (
                    <ul className="divide-border-subtle divide-y">
                      {data.quality_controls.map((control) => (
                        <li
                          key={control.key}
                          className="flex min-w-0 items-start gap-3 py-3 first:pt-0 last:pb-0"
                        >
                          {control.supported ? (
                            <CircleCheck
                              className="text-success mt-0.5 size-5 shrink-0"
                              aria-hidden="true"
                            />
                          ) : (
                            <CircleHelp
                              className="text-warning mt-0.5 size-5 shrink-0"
                              aria-hidden="true"
                            />
                          )}
                          <div className="min-w-0 flex-1">
                            <p className="text-label text-text-primary font-semibold">
                              {control.label}
                            </p>
                            {control.reason ? (
                              <p className="text-caption text-text-secondary mt-0.5">
                                {control.reason}
                              </p>
                            ) : null}
                          </div>
                          <span className="text-caption text-text-secondary shrink-0">
                            {control.supported ? 'Available' : 'Not recorded'}
                          </span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <EmptyState
                      title="No forecast quality checks"
                      description="There are no quality checks to show for this pipeline."
                    />
                  )}
                </Card>

                <Card className="tablet:p-5 min-w-0 p-4" elevation="sm">
                  <div className="mb-4">
                    <h2 className="text-h2 text-text-primary font-semibold">
                      Active pipeline by division
                    </h2>
                    <p className="text-body-sm text-text-secondary mt-1">
                      Current active opportunities by division.
                    </p>
                  </div>
                  {data.division_rows.length ? (
                    <div className="space-y-3">
                      {data.division_rows.map((row) => (
                        <div
                          key={row.division}
                          className="rounded-control border-border-subtle border p-3.5"
                        >
                          <div className="flex min-w-0 flex-wrap items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="text-label text-text-primary font-semibold">
                                {row.division_label}
                              </p>
                              <p className="text-caption text-text-secondary mt-0.5">
                                {row.opportunities}{' '}
                                {row.opportunities === 1 ? 'opportunity' : 'opportunities'}
                              </p>
                            </div>
                            <p className="text-label text-text-primary text-right font-semibold tabular-nums">
                              {money(row.weighted_forecast)} weighted
                            </p>
                          </div>
                          <p className="text-caption text-text-secondary mt-2">
                            Pipeline value: {money(row.pipeline)}
                            {row.display_target_gap
                              ? ` · Target gap: ${row.display_target_gap}`
                              : ''}
                          </p>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <EmptyState
                      title="No active opportunities"
                      description="There are no active opportunities to summarize by division."
                    />
                  )}
                </Card>

                <details className="rounded-surface border-border-subtle bg-surface tablet:p-5 border p-4">
                  <summary className="text-label text-text-primary cursor-pointer font-semibold">
                    How this forecast is calculated
                  </summary>
                  <div className="text-body-sm text-text-secondary mt-3 space-y-4">
                    <p>
                      Forecast values use active revenue leads and the stage weights returned by the
                      revenue service. The scenario changes the weighted estimate; it does not
                      change the underlying opportunities.
                    </p>
                    <p>
                      The selected dates determine which revenue targets are shown. Pipeline values
                      reflect today’s active opportunities, independent of the selected period.
                    </p>
                    <p>
                      Weighted opportunity values are estimates, not cash received. Payment receipts
                      are not represented by this forecast.
                    </p>
                    {data?.methodology?.source_label ? (
                      <p>
                        Forecast source:{' '}
                        <span className="text-text-primary font-medium">
                          {data.methodology.source_label}
                        </span>
                      </p>
                    ) : null}
                    {data?.methodology?.status_weights?.length ? (
                      <div>
                        <h3 className="text-label text-text-primary mb-2 font-semibold">
                          Stage weights
                        </h3>
                        <ul className="tablet:grid-cols-2 grid gap-2">
                          {data.methodology.status_weights.map((stage) => (
                            <li
                              key={stage.status}
                              className="bg-surface-muted rounded-control border-border-subtle flex items-center justify-between gap-3 border px-3 py-2"
                            >
                              <span>{stage.label}</span>
                              <span className="text-text-primary font-medium tabular-nums">
                                {forecastWeight(stage.weight)}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    ) : null}
                    {data?.methodology?.limitations?.length ? (
                      <div>
                        <h3 className="text-label text-text-primary mb-2 font-semibold">
                          Forecast limitations
                        </h3>
                        <ul className="list-disc space-y-1 pl-5">
                          {data.methodology.limitations.map((limitation) => (
                            <li key={limitation}>{forecastLimitationCopy(limitation)}</li>
                          ))}
                        </ul>
                      </div>
                    ) : null}
                  </div>
                </details>
              </div>
            ) : null}
          </>
        )}
      </div>
    </PageLayout>
  )
}
