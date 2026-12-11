import {
  PLAYBOOK_DIVISIONS,
  PLAYBOOK_PERSONAS,
  PLAYBOOK_STAGES,
  PLAYBOOK_STATUSES,
} from './playbooks.api'

export interface MarketingPlaybooksSearch {
  q: string
  division: 'all' | (typeof PLAYBOOK_DIVISIONS)[number]['value']
  stage: 'all' | (typeof PLAYBOOK_STAGES)[number]['value']
  persona: 'all' | (typeof PLAYBOOK_PERSONAS)[number]['value']
  status: 'all' | (typeof PLAYBOOK_STATUSES)[number]['value']
}

export function validateMarketingPlaybooksSearch(
  search: Record<string, unknown>,
): MarketingPlaybooksSearch {
  const contains = (values: readonly { value: string }[], value: unknown) =>
    values.some((option) => option.value === value)
  return {
    q: typeof search.q === 'string' ? search.q.trim().slice(0, 120) : '',
    division: contains(PLAYBOOK_DIVISIONS, search.division)
      ? (search.division as MarketingPlaybooksSearch['division'])
      : 'all',
    stage: contains(PLAYBOOK_STAGES, search.stage)
      ? (search.stage as MarketingPlaybooksSearch['stage'])
      : 'all',
    persona: contains(PLAYBOOK_PERSONAS, search.persona)
      ? (search.persona as MarketingPlaybooksSearch['persona'])
      : 'all',
    status: contains(PLAYBOOK_STATUSES, search.status)
      ? (search.status as MarketingPlaybooksSearch['status'])
      : 'all',
  }
}
