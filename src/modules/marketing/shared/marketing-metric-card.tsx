import type { ReactNode } from 'react'
import { ChartNoAxesCombined } from 'lucide-react'

import { Card } from '@/shared/ui/card'

export function MarketingMetricCard({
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
  return (
    <Card className="dashboard-enter bg-surface-muted/35 min-w-0 p-4" elevation="sm">
      <div className="flex min-w-0 items-start gap-3">
        <span className="bg-nav-area-marketing-soft text-nav-area-marketing rounded-control flex size-10 shrink-0 items-center justify-center">
          {icon ?? <ChartNoAxesCombined className="size-5" aria-hidden="true" />}
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-overline text-text-secondary line-clamp-2 min-h-8 tracking-wide uppercase">
            {label}
          </p>
          <p
            className="text-h2 text-text-primary mt-1 truncate font-semibold tabular-nums"
            title={value}
          >
            {value}
          </p>
          <p className="text-caption text-text-secondary mt-1 min-h-8 leading-4 break-words">
            {detail ?? 'Current reporting period'}
          </p>
        </div>
      </div>
    </Card>
  )
}
