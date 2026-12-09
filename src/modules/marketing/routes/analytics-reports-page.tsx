import type { ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useNavigate, useSearch } from '@tanstack/react-router'
import {
  Building2,
  CalendarDays,
  ChartNoAxesCombined,
  CircleCheck,
  CircleDollarSign,
  CircleHelp,
  FileBarChart2,
  Megaphone,
  Phone,
  Share2,
  Target,
  TrendingUp,
  Users,
} from 'lucide-react'

import { authSessionQueryOptions, hasPermission } from '@/shared/auth/session'
import { Alert } from '@/shared/ui/alert'
import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'
import { DropdownSelect } from '@/shared/ui/dropdown-select'
import { EmptyState, ErrorState, Skeleton } from '@/shared/ui/feedback-states'
import { PageLayout } from '@/shared/ui/page-layout'
import { ProgressBar } from '@/shared/ui/progress-bar'
import { StatusChip, type StatusTone } from '@/shared/ui/status-chip'

import type { MarketingAnalyticsResponse } from '../features/performance/performance.api'
import { marketingPerformanceQueries } from '../features/performance/performance.queries'
import type { MarketingAnalyticsSearch } from '../features/performance/performance.search'
import { MarketingMetricCard } from '../shared/marketing-metric-card'

const tabs: Array<{ id: MarketingAnalyticsSearch['tab']; label: string }> = [
  { id: 'overview', label: 'Overview' },
  { id: 'leads', label: 'Lead analytics' },
  { id: 'content', label: 'Content analytics' },
  { id: 'revenue', label: 'Revenue' },
  { id: 'team', label: 'Team scorecard' },
]

function localDate(value: Date): string {
  const year = value.getFullYear()
  const month = String(value.getMonth() + 1).padStart(2, '0')
  const day = String(value.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function periodRange(period: MarketingAnalyticsSearch['period']): {
  period_start: string
  period_end: string
} {
  const end = new Date()
  const start = new Date(end)
  if (period === 'month') start.setDate(end.getDate() - 29)
  else if (period === 'quarter') start.setDate(end.getDate() - 89)
  else start.setDate(end.getDate() - 6)
  return { period_start: localDate(start), period_end: localDate(end) }
}

function money(value: string | number | null | undefined): string {
  if (value === null || value === undefined || value === '') return '—'
  const parsed = Number(value)
  return Number.isFinite(parsed)
    ? new Intl.NumberFormat('en-NG', {
        style: 'currency',
        currency: 'NGN',
        maximumFractionDigits: 0,
      }).format(parsed)
    : '—'
}

function number(value: number | string | null | undefined): string {
  if (value === null || value === undefined || value === '') return '—'
  const parsed = Number(value)
  return Number.isFinite(parsed)
    ? new Intl.NumberFormat('en-NG', { maximumFractionDigits: 1 }).format(parsed)
    : '—'
}

function shareLabel(value: number): string {
  const bounded = Number.isFinite(value) ? Math.min(100, Math.max(0, value)) : 0
  return `${new Intl.NumberFormat('en-NG', { maximumFractionDigits: 1 }).format(bounded)}%`
}

function countLabel(value: number, singular: string, plural: string): string {
  return `${number(value)} ${value === 1 ? singular : plural}`
}

function periodLabel(period: MarketingAnalyticsSearch['period']): string {
  if (period === 'month') return 'Last 30 days'
  if (period === 'quarter') return 'Last 90 days'
  return 'Last 7 days'
}

function scopeKey(permissions: Record<string, string[]>, employeeId: string): string {
  const permissionSignature = Object.entries(permissions)
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([resource, actions]) => `${resource}:${[...actions].sort().join(',')}`)
    .join('|')
  return `${employeeId}:${permissionSignature}`
}

function toneFor(status: string): StatusTone {
  if (status === 'on_track' || status === 'completed') return 'success'
  if (status === 'at_risk') return 'warning'
  if (status === 'off_track') return 'danger'
  return 'neutral'
}

function labelFor(status: string): string {
  return status.replaceAll('_', ' ').replace(/\b\w/g, (character) => character.toUpperCase())
}

function Metric({
  label,
  value,
  detail,
  icon,
}: {
  label: string
  value: string
  detail?: string
  icon?: ReactNode
}) {
  return <MarketingMetricCard label={label} value={value} detail={detail} icon={icon} />
}

function SectionHeading({ title, description }: { title: string; description?: string }) {
  return (
    <div className="mb-4">
      <h2 className="text-h2 text-text-primary font-semibold">{title}</h2>
      {description ? <p className="text-body-sm text-text-secondary mt-1">{description}</p> : null}
    </div>
  )
}

function BarRows({
  rows,
  label,
  valueLabel,
}: {
  rows: Array<{ label: string; value: number; percentage: number }>
  label: string
  valueLabel: string
}) {
  if (!rows.length)
    return (
      <EmptyState
        title="No data for this period"
        description="There is no activity to display for the selected dates."
      />
    )
  return (
    <ul aria-label={label} className="space-y-2.5">
      {[...rows]
        .sort((left, right) => right.value - left.value)
        .map((row) => (
          <li
            key={row.label}
            className="rounded-control border-border-subtle bg-surface-muted/35 min-w-0 border p-3.5"
          >
            <div className="flex min-w-0 items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-body-sm text-text-primary font-semibold break-words">
                  {row.label}
                </p>
                <p className="text-caption text-text-secondary mt-0.5">
                  {countLabel(row.value, valueLabel, `${valueLabel}s`)}
                </p>
              </div>
              <span className="bg-nav-area-marketing-soft text-nav-area-marketing rounded-pill text-caption shrink-0 px-2.5 py-1 font-semibold tabular-nums">
                {shareLabel(row.percentage)}
              </span>
            </div>
            <ProgressBar
              className="mt-3 h-2"
              value={row.percentage}
              label={`${row.label} share of leads`}
              valueText={`${shareLabel(row.percentage)} of leads; ${countLabel(row.value, valueLabel, `${valueLabel}s`)}`}
              fillClassName="bg-nav-area-marketing"
            />
          </li>
        ))}
    </ul>
  )
}

function LeadBreakdownCard({
  id,
  eyebrow,
  title,
  description,
  total,
  icon,
  rows,
}: {
  id: string
  eyebrow: string
  title: string
  description: string
  total: number
  icon: ReactNode
  rows: Array<{ label: string; count: number; percentage: number }>
}) {
  return (
    <Card className="tablet:p-5 min-w-0 p-4" elevation="sm" role="region" aria-labelledby={id}>
      <div className="mb-4 flex min-w-0 flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 flex-1 items-start gap-3">
          <span className="bg-nav-area-marketing-soft text-nav-area-marketing rounded-control flex size-10 shrink-0 items-center justify-center">
            {icon}
          </span>
          <div className="min-w-0">
            <p className="text-overline text-nav-area-marketing font-semibold tracking-wide uppercase">
              {eyebrow}
            </p>
            <h2 id={id} className="text-h3 text-text-primary mt-0.5 font-semibold">
              {title}
            </h2>
            <p className="text-body-sm text-text-secondary mt-1">{description}</p>
          </div>
        </div>
        <div className="rounded-control bg-surface-muted min-w-20 px-3 py-2 text-right">
          <p className="text-caption text-text-secondary">In period</p>
          <p className="text-label text-text-primary mt-0.5 font-semibold tabular-nums">
            {countLabel(total, 'lead', 'leads')}
          </p>
        </div>
      </div>
      <BarRows
        label={title}
        valueLabel="lead"
        rows={rows.map((row) => ({
          label: row.label,
          value: row.count,
          percentage: row.percentage,
        }))}
      />
    </Card>
  )
}

function TargetRows({
  data,
}: {
  data: MarketingAnalyticsResponse['overview']['target_vs_actual']
}) {
  if (!data.length)
    return (
      <EmptyState
        title="No revenue targets for this period"
        description="Revenue targets will appear here when they overlap the selected dates."
      />
    )
  return (
    <div className="space-y-3">
      {data.map((row) => (
        <div key={row.id} className="rounded-control border-border-subtle border p-3.5">
          <div className="flex min-w-0 flex-wrap items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <p className="text-label text-text-primary font-semibold break-words">{row.label}</p>
              <p className="text-caption text-text-secondary mt-0.5">
                {row.period}
                {row.unit ? ` · ${row.unit}` : ''}
              </p>
            </div>
            <StatusChip dense label={labelFor(row.status)} tone={toneFor(row.status)} />
          </div>
          <div className="text-caption text-text-secondary mt-3 flex flex-wrap justify-between gap-2">
            <span>
              Actual:{' '}
              <strong className="text-text-primary">
                {number(row.actual)}
                {row.unit ? ` ${row.unit}` : ''}
              </strong>
            </span>
            <span>
              Target:{' '}
              <strong className="text-text-primary">
                {number(row.target)}
                {row.unit ? ` ${row.unit}` : ''}
              </strong>
            </span>
            <span>{Math.round(row.progress_pct)}%</span>
          </div>
          <ProgressBar
            className="mt-2"
            value={row.progress_pct}
            label={`${row.label} target progress`}
            valueText={`${row.progress_pct}%`}
            fillClassName="bg-nav-area-marketing"
          />
        </div>
      ))}
    </div>
  )
}

function OverviewTab({ data }: { data: MarketingAnalyticsResponse }) {
  return (
    <div
      className="space-y-5"
      role="tabpanel"
      id="analytics-panel-overview"
      aria-labelledby="analytics-tab-overview"
    >
      <div className="tablet:grid-cols-2 wide:grid-cols-4 grid gap-3">
        <Metric
          label="Leads captured"
          value={number(data.overview.leads_this_period)}
          detail="Created during this period."
          icon={<Users className="size-5" aria-hidden="true" />}
        />
        <Metric
          label="Won-lead value"
          value={money(data.overview.revenue_closed)}
          detail="Estimated value; payments received are not included."
          icon={<CircleDollarSign className="size-5" aria-hidden="true" />}
        />
        <Metric
          label="Average won deal"
          value={money(data.overview.avg_deal_value)}
          detail={`${countLabel(data.overview.won_deal_count, 'won deal', 'won deals')}.`}
          icon={<TrendingUp className="size-5" aria-hidden="true" />}
        />
        <Metric
          label="Active campaigns"
          value={number(data.campaign_summary.active_campaigns)}
          detail={`${countLabel(data.campaign_summary.total_campaigns, 'campaign overlaps', 'campaigns overlap')} this period.`}
          icon={<Megaphone className="size-5" aria-hidden="true" />}
        />
      </div>
      <div className="tablet:grid-cols-2 grid gap-4">
        <LeadBreakdownCard
          id="analytics-leads-by-source"
          eyebrow="Acquisition"
          title="Leads by source"
          description="See how leads reached the team."
          total={data.overview.leads_this_period}
          icon={<Share2 className="size-5" aria-hidden="true" />}
          rows={data.overview.leads_by_source}
        />
        <LeadBreakdownCard
          id="analytics-leads-by-division"
          eyebrow="Team distribution"
          title="Leads by division"
          description="See where leads are assigned."
          total={data.overview.leads_this_period}
          icon={<Building2 className="size-5" aria-hidden="true" />}
          rows={data.overview.leads_by_division}
        />
      </div>
      <Card className="tablet:p-5 min-w-0 p-4" elevation="sm">
        <SectionHeading
          title="Weekly content output"
          description="Planned and published calendar items by week."
        />
        {data.overview.weekly_content_output.length ? (
          <div className="tablet:grid-cols-2 wide:grid-cols-4 grid gap-3">
            {data.overview.weekly_content_output.map((row) => (
              <div key={row.week_start} className="rounded-control bg-surface-muted p-3.5">
                <p className="text-caption text-text-secondary">Week of {row.week_start}</p>
                <p className="text-h3 text-text-primary mt-1 font-semibold">
                  {row.published} <span className="text-caption font-normal">published</span>
                </p>
                <p className="text-caption text-text-secondary mt-1">{row.planned} planned</p>
              </div>
            ))}
          </div>
        ) : (
          <EmptyState
            title="No content output"
            description="There are no content items scheduled or published for these dates."
          />
        )}
      </Card>
      <DataNotes notes={data.data_notes} />
    </div>
  )
}

function LeadsTab({ data }: { data: MarketingAnalyticsResponse }) {
  return (
    <div
      className="space-y-5"
      role="tabpanel"
      id="analytics-panel-leads"
      aria-labelledby="analytics-tab-leads"
    >
      <div className="tablet:grid-cols-2 wide:grid-cols-4 grid gap-3">
        <Metric
          label="New leads"
          value={number(data.lead_analytics.new_leads)}
          icon={<Users className="size-5" aria-hidden="true" />}
        />
        <Metric
          label="Contacted"
          value={number(data.lead_analytics.contacted)}
          detail={`${Math.round(data.lead_analytics.contacted_pct)}% of this period’s leads.`}
          icon={<Phone className="size-5" aria-hidden="true" />}
        />
        <Metric
          label="Overdue first responses"
          value={number(data.lead_analytics.sla_overdue)}
          detail="Based on recorded response due dates and SLA status."
          icon={<CalendarDays className="size-5" aria-hidden="true" />}
        />
        <Metric
          label="Won leads"
          value={number(data.lead_analytics.won)}
          detail="Lead stage, not payment confirmation."
          icon={<CircleCheck className="size-5" aria-hidden="true" />}
        />
      </div>
      <Card className="tablet:p-5 min-w-0 p-4" elevation="sm">
        <SectionHeading
          title="Lead source performance"
          description="Contact rate and won conversions by recorded source."
        />
        {data.lead_analytics.source_breakdown.length ? (
          <div className="tablet:grid-cols-2 grid gap-3">
            {data.lead_analytics.source_breakdown.map((row) => (
              <div key={row.label} className="rounded-control border-border-subtle border p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-label text-text-primary font-semibold">{row.label}</h3>
                  <StatusChip
                    dense
                    label={`${Math.round(row.contacted_pct)}% contacted`}
                    tone={row.contacted_pct >= 80 ? 'success' : 'warning'}
                  />
                </div>
                <div className="text-caption text-text-secondary mt-3 grid grid-cols-2 gap-2">
                  <span>{row.leads} leads</span>
                  <span>{row.converted} won</span>
                  <span className="col-span-2">
                    Estimated cost per lead:{' '}
                    {row.estimated_cpl === null ? 'Not available' : money(row.estimated_cpl)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <EmptyState
            title="No lead source results"
            description="The selected period has no source rows to report."
          />
        )}
      </Card>
      <DataNotes
        notes={data.data_notes.filter(
          (note) => note.includes('attribution') || note.includes('Revenue'),
        )}
      />
    </div>
  )
}

function ContentTab({ data }: { data: MarketingAnalyticsResponse }) {
  const content = data.content_analytics
  return (
    <div
      className="space-y-5"
      role="tabpanel"
      id="analytics-panel-content"
      aria-labelledby="analytics-tab-content"
    >
      <div className="tablet:grid-cols-2 wide:grid-cols-4 grid gap-3">
        <Metric
          label="Planned content"
          value={number(content.planned)}
          icon={<CalendarDays className="size-5" aria-hidden="true" />}
        />
        <Metric
          label="Published content"
          value={number(content.published)}
          icon={<CircleCheck className="size-5" aria-hidden="true" />}
        />
        <Metric
          label="Publishing compliance"
          value={content.planned > 0 ? `${Math.round(content.compliance_pct)}%` : '—'}
          detail={
            content.planned > 0
              ? 'Published divided by planned calendar items.'
              : 'No planned items to assess.'
          }
          icon={<TrendingUp className="size-5" aria-hidden="true" />}
        />
        <Metric
          label="Top platform"
          value={content.top_platform?.label ?? 'No data'}
          detail={
            content.top_platform
              ? `${content.top_platform.published} published of ${content.top_platform.planned} planned.`
              : 'No platform activity in this period.'
          }
          icon={<Megaphone className="size-5" aria-hidden="true" />}
        />
      </div>
      <div className="tablet:grid-cols-2 grid gap-4">
        <Card className="tablet:p-5 min-w-0 p-4" elevation="sm">
          <SectionHeading title="Publishing by platform" />
          {content.platforms.length ? (
            <div className="space-y-3">
              {content.platforms.map((row) => (
                <div
                  key={row.platform}
                  className="rounded-control border-border-subtle border p-3.5"
                >
                  <div className="flex justify-between gap-3">
                    <span className="text-label text-text-primary font-semibold">{row.label}</span>
                    <span className="text-caption text-text-secondary">
                      {row.published}/{row.planned}
                    </span>
                  </div>
                  <ProgressBar
                    className="mt-2"
                    label={`${row.label} published content`}
                    value={row.planned ? (row.published / row.planned) * 100 : 0}
                    valueText={`${row.published} of ${row.planned} published`}
                    fillClassName="bg-nav-area-marketing"
                  />
                </div>
              ))}
            </div>
          ) : (
            <EmptyState
              title="No platform data"
              description="There is no scheduled or published content for these platforms in this period."
            />
          )}
        </Card>
        <Card className="tablet:p-5 min-w-0 p-4" elevation="sm">
          <SectionHeading title="Publishing by format" />
          {content.by_format.length ? (
            <div className="space-y-3">
              {content.by_format.map((row) => (
                <div key={row.format} className="rounded-control border-border-subtle border p-3.5">
                  <p className="text-label text-text-primary font-semibold">{row.label}</p>
                  <p className="text-caption text-text-secondary mt-1">
                    {row.published} published of {row.planned} planned
                  </p>
                  <p className="text-caption text-text-secondary mt-1">
                    Average reach: {row.avg_reach === null ? 'Not recorded' : number(row.avg_reach)}
                  </p>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState
              title="No format data"
              description="There is no content activity by format for these dates."
            />
          )}
        </Card>
      </div>
      <DataNotes notes={data.data_notes.filter((note) => note.includes('Ad metrics'))} />
    </div>
  )
}

function RevenueTab({ data }: { data: MarketingAnalyticsResponse }) {
  const revenue = data.revenue
  return (
    <div
      className="space-y-5"
      role="tabpanel"
      id="analytics-panel-revenue"
      aria-labelledby="analytics-tab-revenue"
    >
      <Alert tone="info" title="Revenue is estimated from lead records">
        Won-lead values are estimates and do not represent payments received.
      </Alert>
      <div className="tablet:grid-cols-2 wide:grid-cols-4 grid gap-3">
        <Metric
          label="Estimated closed revenue"
          value={money(revenue.total_closed)}
          detail={`${countLabel(revenue.deals_closed, 'won lead', 'won leads')}.`}
          icon={<CircleDollarSign className="size-5" aria-hidden="true" />}
        />
        <Metric
          label="Revenue target"
          value={revenue.target === null ? 'No target set' : money(revenue.target)}
          detail={
            revenue.target === null
              ? 'Set an active revenue target to track achievement.'
              : 'Active revenue targets overlapping this period.'
          }
          icon={<Target className="size-5" aria-hidden="true" />}
        />
        <Metric
          label="Achievement"
          value={revenue.achievement_pct === null ? '—' : `${Math.round(revenue.achievement_pct)}%`}
          detail={
            revenue.achievement_pct === null
              ? 'A revenue target is needed to calculate achievement.'
              : 'Compared with revenue targets for this period.'
          }
          icon={<TrendingUp className="size-5" aria-hidden="true" />}
        />
        <Metric
          label="Campaign-attributed revenue"
          value={money(data.campaign_summary.won_revenue)}
          detail={`${countLabel(data.campaign_summary.attributed_leads, 'campaign-attributed lead', 'campaign-attributed leads')}.`}
          icon={<Megaphone className="size-5" aria-hidden="true" />}
        />
      </div>
      <Card className="tablet:p-5 min-w-0 p-4" elevation="sm">
        <SectionHeading
          title="Revenue targets vs. actual"
          description="Actuals use estimated won-lead values; targets use active revenue targets assigned within your access scope."
        />
        <TargetRows data={data.overview.target_vs_actual} />
      </Card>
      <Card className="tablet:p-5 min-w-0 p-4" elevation="sm">
        <SectionHeading
          title="Estimated closed revenue by division"
          description="Won-lead value by division. Revenue targets are not set by division."
        />
        {revenue.by_division.length ? (
          <div className="tablet:grid-cols-2 grid gap-3">
            {revenue.by_division.map((row) => (
              <div key={row.label} className="rounded-control border-border-subtle border p-3.5">
                <div className="flex justify-between gap-3">
                  <p className="text-label text-text-primary font-semibold">{row.label}</p>
                  <StatusChip
                    dense
                    label={`${row.deals_closed} won`}
                    tone={row.deals_closed ? 'success' : 'neutral'}
                  />
                </div>
                <p className="text-h3 text-text-primary mt-2 font-semibold tabular-nums">
                  {money(row.actual)}
                </p>
                <p className="text-caption text-text-secondary mt-1">No division target</p>
              </div>
            ))}
          </div>
        ) : (
          <EmptyState
            title="No won revenue by division"
            description="There are no won leads to summarize for these dates."
          />
        )}
      </Card>
      <DataNotes
        notes={data.data_notes.filter(
          (note) => note.includes('Revenue') || note.includes('Client score'),
        )}
      />
    </div>
  )
}

function TeamTab({ data }: { data: MarketingAnalyticsResponse }) {
  return (
    <div
      className="space-y-5"
      role="tabpanel"
      id="analytics-panel-team"
      aria-labelledby="analytics-tab-team"
    >
      <Card className="tablet:p-5 min-w-0 p-4" elevation="sm">
        <SectionHeading
          title="Team scorecard"
          description="Lead contact, activity, and won-stage indicators for owners represented in the selected period."
        />
        {data.team_scorecard.length ? (
          <div className="space-y-3">
            {data.team_scorecard.map((row) => (
              <div
                key={row.employee_id}
                className="rounded-control border-border-subtle border p-3.5"
              >
                <div className="flex min-w-0 flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-label text-text-primary font-semibold break-words">
                      {row.employee_name}
                    </p>
                    <p className="text-caption text-text-secondary mt-0.5">
                      {row.role || 'Role not recorded'}
                    </p>
                  </div>
                  <StatusChip dense label={labelFor(row.status)} tone={toneFor(row.status)} />
                </div>
                <div className="tablet:grid-cols-4 mt-3 grid grid-cols-2 gap-3">
                  <p className="text-caption text-text-secondary">
                    Leads <strong className="text-text-primary block">{row.leads}</strong>
                  </p>
                  <p className="text-caption text-text-secondary">
                    Contacted{' '}
                    <strong className="text-text-primary block">
                      {Math.round(row.contacted_pct)}%
                    </strong>
                  </p>
                  <p className="text-caption text-text-secondary">
                    Activities <strong className="text-text-primary block">{row.activities}</strong>
                  </p>
                  <p className="text-caption text-text-secondary">
                    Won <strong className="text-text-primary block">{row.won}</strong>
                  </p>
                </div>
                <ProgressBar
                  className="mt-3"
                  label={`${row.employee_name} team score`}
                  value={row.score}
                  valueText={`${row.score} score`}
                  fillClassName="bg-nav-area-marketing"
                />
              </div>
            ))}
          </div>
        ) : (
          <EmptyState
            title="No team activity for this period"
            description="Lead owners with activity will appear here for the selected dates."
          />
        )}
      </Card>
      <DataNotes notes={data.data_notes} />
    </div>
  )
}

function DataNotes({ notes }: { notes: string[] }) {
  if (!notes.length) return null
  return (
    <details className="rounded-surface border-border-subtle bg-surface border p-4">
      <summary className="text-label text-text-primary flex cursor-pointer list-none items-center gap-2 font-semibold">
        <CircleHelp className="text-nav-area-marketing size-4" aria-hidden="true" /> How to read
        these figures
      </summary>
      <ul className="text-caption text-text-secondary mt-3 list-disc space-y-1 pl-5">
        {notes.map((note) => (
          <li key={note}>{note}</li>
        ))}
      </ul>
    </details>
  )
}

function AnalyticsContent({
  data,
  tab,
}: {
  data: MarketingAnalyticsResponse
  tab: MarketingAnalyticsSearch['tab']
}) {
  if (tab === 'leads') return <LeadsTab data={data} />
  if (tab === 'content') return <ContentTab data={data} />
  if (tab === 'revenue') return <RevenueTab data={data} />
  if (tab === 'team') return <TeamTab data={data} />
  return <OverviewTab data={data} />
}

export function MarketingAnalyticsReportsPage() {
  const navigate = useNavigate()
  const search = useSearch({ from: '/_protected/marketing/analytics' }) as MarketingAnalyticsSearch
  const sessionQuery = useQuery(authSessionQueryOptions())
  const session = sessionQuery.data
  const permissions = session?.permissions ?? {}
  const canView = Boolean(session && hasPermission(permissions, 'marketing_dashboard', 'view'))
  const userId = session?.user.id ?? 0
  const scope = scopeKey(permissions, session?.employee.employee_id ?? '')
  const params = periodRange(search.period)
  const analytics = useQuery({
    ...marketingPerformanceQueries.analytics(userId, scope, params),
    enabled: canView,
  })

  function updateSearch(patch: Partial<MarketingAnalyticsSearch>) {
    void navigate({
      to: '/marketing/analytics',
      search: (previous: MarketingAnalyticsSearch) => ({ ...previous, ...patch }),
      resetScroll: false,
    })
  }

  const data = analytics.data
  return (
    <PageLayout
      title="Analytics & reports"
      subtitle="Review lead, campaign, content, revenue, and team performance for a selected period."
      leading={<FileBarChart2 className="text-nav-area-marketing size-5" aria-hidden="true" />}
      actionsInline
    >
      <div className="space-y-5">
        {!session && sessionQuery.isError ? (
          <ErrorState
            title="Your access could not be checked"
            description="Retry loading your session before opening Marketing analytics."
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
            title="Marketing analytics is unavailable"
            description="Your role does not have permission to view Marketing analytics."
          />
        ) : (
          <>
            <Card
              className="flex min-w-0 flex-wrap items-center justify-between gap-3 p-4"
              elevation="sm"
            >
              <div className="flex min-w-0 items-start gap-3">
                <span className="bg-nav-area-marketing-soft text-nav-area-marketing rounded-control flex size-10 shrink-0 items-center justify-center">
                  <ChartNoAxesCombined className="size-5" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-overline text-nav-area-marketing font-semibold">
                    Reporting period
                  </p>
                  <h2 className="text-h3 text-text-primary mt-0.5 font-semibold">
                    {periodLabel(search.period)}
                  </h2>
                  <p className="text-caption text-text-secondary mt-0.5">
                    {params.period_start} – {params.period_end}
                  </p>
                </div>
              </div>
              <DropdownSelect
                label="Reporting period"
                value={search.period}
                options={[
                  { value: 'week', label: 'Last 7 days' },
                  { value: 'month', label: 'Last 30 days' },
                  { value: 'quarter', label: 'Last 90 days' },
                ]}
                onChange={(period) =>
                  updateSearch({ period: period as MarketingAnalyticsSearch['period'] })
                }
              />
            </Card>

            <div
              className="min-w-0 overflow-x-auto pb-1"
              role="tablist"
              aria-label="Marketing analytics reports"
            >
              <div className="rounded-control border-border-subtle bg-surface flex min-w-max gap-1 border p-1">
                {tabs.map((tab) => (
                  <button
                    key={tab.id}
                    id={`analytics-tab-${tab.id}`}
                    type="button"
                    role="tab"
                    aria-selected={search.tab === tab.id}
                    aria-controls={`analytics-panel-${tab.id}`}
                    tabIndex={search.tab === tab.id ? 0 : -1}
                    onClick={() => updateSearch({ tab: tab.id })}
                    onKeyDown={(event) => {
                      if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return
                      event.preventDefault()
                      const currentIndex = tabs.findIndex(({ id }) => id === search.tab)
                      const offset = event.key === 'ArrowRight' ? 1 : -1
                      const next = tabs[(currentIndex + offset + tabs.length) % tabs.length]
                      updateSearch({ tab: next.id })
                      requestAnimationFrame(() =>
                        document.getElementById(`analytics-tab-${next.id}`)?.focus(),
                      )
                    }}
                    className={`rounded-control text-caption focus-visible:shadow-focus-ring min-h-10 px-3 font-semibold transition-colors focus-visible:outline-none ${search.tab === tab.id ? 'bg-nav-area-marketing-soft text-nav-area-marketing' : 'text-text-secondary hover:bg-surface-muted hover:text-text-primary'}`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {analytics.isError && !data ? (
              <ErrorState
                title="Marketing analytics could not load"
                description="Reporting data is temporarily unavailable. Please try again."
                error={analytics.error}
                action={
                  <Button variant="outline" onClick={() => void analytics.refetch()}>
                    Try again
                  </Button>
                }
              />
            ) : null}
            {analytics.isError && data ? (
              <Alert tone="warning" role="status" title="Showing saved report data">
                The latest refresh failed. These figures may be out of date.{' '}
                <Button variant="ghost" size="sm" onClick={() => void analytics.refetch()}>
                  Retry
                </Button>
              </Alert>
            ) : null}
            {analytics.isPending ? (
              <div className="space-y-4" aria-label="Loading Marketing analytics" aria-busy="true">
                <div className="tablet:grid-cols-2 grid gap-3">
                  <Skeleton variant="card" />
                  <Skeleton variant="card" />
                </div>
                <Skeleton variant="card" />
                <Skeleton variant="card" />
              </div>
            ) : null}
            {data ? (
              <>
                {analytics.isFetching ? (
                  <p className="text-caption text-text-muted" role="status">
                    Updating report…
                  </p>
                ) : null}
                <AnalyticsContent data={data} tab={search.tab} />
              </>
            ) : null}
          </>
        )}
      </div>
    </PageLayout>
  )
}
