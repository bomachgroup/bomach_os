import { LEAD_DIVISIONS, LEAD_SOURCES, LEAD_STATUSES } from './leads.api'

const DIVISIONS: string[] = LEAD_DIVISIONS.map((item) => item.value)
const SOURCES: string[] = LEAD_SOURCES.map((item) => item.value)
const STATUSES: string[] = LEAD_STATUSES.map((item) => item.value)
const CONTROL_FILTERS = ['all', 'hot', 'breach', 'stale', 'reactivate'] as const

function validDate(value: unknown): string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return ''
  const parsed = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value ? value : ''
}

function positiveId(value: unknown): string {
  const raw = typeof value === 'number' ? String(value) : value
  return typeof raw === 'string' && /^\d{1,12}$/.test(raw) && Number(raw) > 0 ? raw : ''
}

export interface LeadJournalSearch {
  q: string
  status: string
  division: string
  source: string
  branchId: string
  assignedToId: string
  dateFrom: string
  dateTo: string
  page: number
  selectedId: string
}

export function validateLeadJournalSearch(search: Record<string, unknown>): LeadJournalSearch {
  const page = Number(search.page)
  return {
    q: typeof search.q === 'string' ? search.q.trim().slice(0, 120) : '',
    status:
      typeof search.status === 'string' && STATUSES.includes(search.status) ? search.status : '',
    division:
      typeof search.division === 'string' && DIVISIONS.includes(search.division)
        ? search.division
        : '',
    source:
      typeof search.source === 'string' && SOURCES.includes(search.source) ? search.source : '',
    branchId: positiveId(search.branchId),
    assignedToId: positiveId(search.assignedToId),
    dateFrom: validDate(search.dateFrom),
    dateTo: validDate(search.dateTo),
    page: Number.isSafeInteger(page) && page > 0 ? Math.min(page, 100_000) : 1,
    selectedId: positiveId(search.selectedId),
  }
}

export interface LeadControlSearch {
  q: string
  filter: (typeof CONTROL_FILTERS)[number]
  division: string
  branchId: string
  assignedToId: string
}

export function validateLeadControlSearch(search: Record<string, unknown>): LeadControlSearch {
  return {
    q: typeof search.q === 'string' ? search.q.trim().slice(0, 120) : '',
    filter:
      typeof search.filter === 'string' &&
      CONTROL_FILTERS.includes(search.filter as LeadControlSearch['filter'])
        ? (search.filter as LeadControlSearch['filter'])
        : 'all',
    division:
      typeof search.division === 'string' && DIVISIONS.includes(search.division)
        ? search.division
        : '',
    branchId: positiveId(search.branchId),
    assignedToId: positiveId(search.assignedToId),
  }
}
