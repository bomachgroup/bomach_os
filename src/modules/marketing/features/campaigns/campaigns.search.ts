const STATUSES = ['all', 'active', 'paused', 'completed', 'draft'] as const
const CHANNELS = ['all', 'social_media', 'email', 'search', 'display', 'video', 'other'] as const
const TABS = ['portfolio', 'requests'] as const

function dateOrEmpty(value: unknown): string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return ''
  const parsed = new Date(`${value}T00:00:00Z`)
  return Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value ? '' : value
}

export interface CampaignsSearch {
  q: string
  status: (typeof STATUSES)[number]
  channel: (typeof CHANNELS)[number]
  periodStart: string
  periodEnd: string
  tab: (typeof TABS)[number]
}

export function validateCampaignsSearch(search: Record<string, unknown>): CampaignsSearch {
  return {
    q: typeof search.q === 'string' ? search.q.trim().slice(0, 120) : '',
    status: STATUSES.includes(search.status as CampaignsSearch['status'])
      ? (search.status as CampaignsSearch['status'])
      : 'all',
    channel: CHANNELS.includes(search.channel as CampaignsSearch['channel'])
      ? (search.channel as CampaignsSearch['channel'])
      : 'all',
    periodStart: dateOrEmpty(search.periodStart),
    periodEnd: dateOrEmpty(search.periodEnd),
    tab: TABS.includes(search.tab as CampaignsSearch['tab'])
      ? (search.tab as CampaignsSearch['tab'])
      : 'portfolio',
  }
}

export interface CampaignWorkspaceSearch {
  tab: 'overview' | 'activity' | 'public-page'
  returnQ: string
  returnStatus: CampaignsSearch['status']
  returnChannel: CampaignsSearch['channel']
  returnPeriodStart: string
  returnPeriodEnd: string
  returnTab: CampaignsSearch['tab']
}

export function validateCampaignWorkspaceSearch(
  search: Record<string, unknown>,
): CampaignWorkspaceSearch {
  return {
    tab: search.tab === 'activity' || search.tab === 'public-page' ? search.tab : 'overview',
    returnQ: typeof search.returnQ === 'string' ? search.returnQ.trim().slice(0, 120) : '',
    returnStatus: STATUSES.includes(search.returnStatus as CampaignsSearch['status'])
      ? (search.returnStatus as CampaignsSearch['status'])
      : 'all',
    returnChannel: CHANNELS.includes(search.returnChannel as CampaignsSearch['channel'])
      ? (search.returnChannel as CampaignsSearch['channel'])
      : 'all',
    returnPeriodStart: dateOrEmpty(search.returnPeriodStart),
    returnPeriodEnd: dateOrEmpty(search.returnPeriodEnd),
    returnTab: TABS.includes(search.returnTab as CampaignsSearch['tab'])
      ? (search.returnTab as CampaignsSearch['tab'])
      : 'portfolio',
  }
}
