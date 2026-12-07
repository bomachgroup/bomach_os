const DIVISIONS = ['real_estate', 'engineering', 'surveying', 'benji', 'ict', 'agriculture']
const PRIORITIES = ['hot', 'warm', 'nurture']
const SLA_FILTERS = ['breach', 'safe']

function dateValue(value: unknown): string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return ''
  const timestamp = Date.parse(`${value}T00:00:00Z`)
  return Number.isNaN(timestamp) || new Date(timestamp).toISOString().slice(0, 10) !== value
    ? ''
    : value
}

export interface MarketingPipelineSearch {
  division: string
  q: string
  priority: string
  sla: string
  dateFrom: string
  dateTo: string
}

export function validateMarketingPipelineSearch(
  search: Record<string, unknown>,
): MarketingPipelineSearch {
  return {
    division:
      typeof search.division === 'string' && DIVISIONS.includes(search.division)
        ? search.division
        : '',
    q: typeof search.q === 'string' ? search.q.trim().slice(0, 120) : '',
    priority:
      typeof search.priority === 'string' && PRIORITIES.includes(search.priority)
        ? search.priority
        : '',
    sla: typeof search.sla === 'string' && SLA_FILTERS.includes(search.sla) ? search.sla : '',
    dateFrom: dateValue(search.dateFrom),
    dateTo: dateValue(search.dateTo),
  }
}

export interface LeadDetailSearch {
  id: string
}

export function validateLeadDetailSearch(search: Record<string, unknown>): LeadDetailSearch {
  const raw = search.id
  const value = typeof raw === 'string' || typeof raw === 'number' ? String(raw) : ''
  return { id: /^\d{1,12}$/.test(value) && Number(value) > 0 ? value : '' }
}
