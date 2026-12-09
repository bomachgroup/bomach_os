import { validateLeadControlSearch, validateLeadJournalSearch } from './leads.search'
import type { LeadControlSearch, LeadJournalSearch } from './leads.search'
import { validateMarketingCommandCenterSearch } from '../overview/overview.search'
import type { MarketingCommandCenterSearch } from '../overview/overview.search'
import { validateMarketingPipelineSearch } from '../pipeline/pipeline.search'
import type { MarketingPipelineSearch } from '../pipeline/pipeline.search'

export interface LeadDetailSearch {
  id: string
  returnTo: string
}

export type LeadReturnTarget =
  | { path: '/marketing/lead-journal'; label: 'Lead 360 journal'; search: LeadJournalSearch }
  | { path: '/marketing/pipeline'; label: 'CRM pipeline'; search: MarketingPipelineSearch }
  | { path: '/marketing/lead-control'; label: 'Lead control tower'; search: LeadControlSearch }
  | {
      path: '/marketing/dashboard'
      label: 'Command centre'
      search: MarketingCommandCenterSearch
    }

type LeadReturnPath = LeadReturnTarget['path']

const FALLBACK_RETURN_CONTEXT = JSON.stringify({ path: '/marketing/pipeline', search: {} })

export function createLeadReturnContext(path: LeadReturnPath, search: object): string {
  return JSON.stringify({ path, search })
}

export function resolveLeadReturnContext(value: unknown): LeadReturnTarget {
  if (typeof value !== 'string' || value.length > 4096) {
    return resolveLeadReturnContext(FALLBACK_RETURN_CONTEXT)
  }

  let context: { path?: unknown; search?: unknown }
  try {
    const parsed: unknown = JSON.parse(value)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return resolveLeadReturnContext(FALLBACK_RETURN_CONTEXT)
    }
    context = parsed as { path?: unknown; search?: unknown }
  } catch {
    return resolveLeadReturnContext(FALLBACK_RETURN_CONTEXT)
  }

  const search =
    context.search && typeof context.search === 'object' && !Array.isArray(context.search)
      ? (context.search as Record<string, unknown>)
      : {}

  switch (context.path) {
    case '/marketing/lead-journal':
      return {
        path: context.path,
        label: 'Lead 360 journal',
        search: validateLeadJournalSearch(search),
      }
    case '/marketing/lead-control':
      return {
        path: context.path,
        label: 'Lead control tower',
        search: validateLeadControlSearch(search),
      }
    case '/marketing/dashboard':
      return {
        path: context.path,
        label: 'Command centre',
        search: validateMarketingCommandCenterSearch(search),
      }
    case '/marketing/pipeline':
    default:
      return {
        path: '/marketing/pipeline',
        label: 'CRM pipeline',
        search: validateMarketingPipelineSearch(search),
      }
  }
}

export function validateLeadDetailSearch(search: Record<string, unknown>): LeadDetailSearch {
  const raw = search.id
  const value = typeof raw === 'string' || typeof raw === 'number' ? String(raw) : ''
  return {
    id: /^\d{1,12}$/.test(value) && Number(value) > 0 ? value : '',
    returnTo: validLeadReturnContext(search.returnTo),
  }
}

function validLeadReturnContext(value: unknown): string {
  if (typeof value !== 'string' || value.length > 4096) return FALLBACK_RETURN_CONTEXT
  try {
    const parsed: unknown = JSON.parse(value)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return FALLBACK_RETURN_CONTEXT
    }
    const context = parsed as { path?: unknown }
    if (
      context.path !== '/marketing/lead-journal' &&
      context.path !== '/marketing/lead-control' &&
      context.path !== '/marketing/dashboard' &&
      context.path !== '/marketing/pipeline'
    ) {
      return FALLBACK_RETURN_CONTEXT
    }
    const target = resolveLeadReturnContext(value)
    return createLeadReturnContext(target.path, target.search)
  } catch {
    return FALLBACK_RETURN_CONTEXT
  }
}
