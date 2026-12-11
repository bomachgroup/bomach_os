export interface MarketingPartnerPortalSearch {
  taskId?: number
  reportId?: number
}

function positiveId(value: unknown): number | undefined {
  const parsed = typeof value === 'string' && value.trim() === '' ? NaN : Number(value)
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : undefined
}

export function validateMarketingPartnerPortalSearch(
  search: Record<string, unknown>,
): MarketingPartnerPortalSearch {
  return {
    taskId: positiveId(search.task_id),
    reportId: positiveId(search.report_id),
  }
}
