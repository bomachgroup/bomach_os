const CALENDAR_STATUSES = [
  'all',
  'briefed',
  'in_progress',
  'in_review',
  'approved',
  'scheduled',
  'published',
  'overdue',
  'archived',
] as const
const MEDIA_TYPES = [
  'all',
  'image',
  'video',
  'document',
  'audio',
  'design_source',
  'other',
] as const
const MEDIA_STATUSES = ['all', 'active', 'archived'] as const
const CONTENT_STATUSES = ['all', 'draft', 'scheduled', 'published', 'archived'] as const

function dateOrEmpty(value: unknown): string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return ''
  const parsed = new Date(`${value}T00:00:00Z`)
  return Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value ? '' : value
}

export interface MarketingCalendarSearch {
  weekStart: string
  q: string
  status: (typeof CALENDAR_STATUSES)[number]
  platform: string
}

export function validateMarketingCalendarSearch(
  search: Record<string, unknown>,
): MarketingCalendarSearch {
  return {
    weekStart: dateOrEmpty(search.weekStart),
    q: typeof search.q === 'string' ? search.q.trim().slice(0, 120) : '',
    status: CALENDAR_STATUSES.includes(search.status as MarketingCalendarSearch['status'])
      ? (search.status as MarketingCalendarSearch['status'])
      : 'all',
    platform: typeof search.platform === 'string' ? search.platform.slice(0, 40) : 'all',
  }
}

export interface MarketingMediaSearch {
  q: string
  type: (typeof MEDIA_TYPES)[number]
  status: (typeof MEDIA_STATUSES)[number]
}

export function validateMarketingMediaSearch(
  search: Record<string, unknown>,
): MarketingMediaSearch {
  return {
    q: typeof search.q === 'string' ? search.q.trim().slice(0, 120) : '',
    type: MEDIA_TYPES.includes(search.type as MarketingMediaSearch['type'])
      ? (search.type as MarketingMediaSearch['type'])
      : 'all',
    status: MEDIA_STATUSES.includes(search.status as MarketingMediaSearch['status'])
      ? (search.status as MarketingMediaSearch['status'])
      : 'active',
  }
}

export interface MarketingContentSearch {
  q: string
  status: (typeof CONTENT_STATUSES)[number]
  contentType: string
}

export function validateMarketingContentSearch(
  search: Record<string, unknown>,
): MarketingContentSearch {
  return {
    q: typeof search.q === 'string' ? search.q.trim().slice(0, 120) : '',
    status: CONTENT_STATUSES.includes(search.status as MarketingContentSearch['status'])
      ? (search.status as MarketingContentSearch['status'])
      : 'all',
    contentType: typeof search.contentType === 'string' ? search.contentType.slice(0, 40) : 'all',
  }
}

export interface MarketingEmailSearch {
  q: string
  status: 'all' | 'sent' | 'failed' | 'draft'
}

export function validateMarketingEmailSearch(
  search: Record<string, unknown>,
): MarketingEmailSearch {
  const status = search.status
  return {
    q: typeof search.q === 'string' ? search.q.trim().slice(0, 120) : '',
    status: status === 'sent' || status === 'failed' || status === 'draft' ? status : 'all',
  }
}
