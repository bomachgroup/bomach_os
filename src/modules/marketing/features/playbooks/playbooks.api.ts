import { apiClient } from '@/shared/api/api-client'

export const PLAYBOOK_DIVISIONS = [
  { value: 'real_estate', label: 'Real Estate' },
  { value: 'engineering', label: 'Engineering & Construction' },
  { value: 'surveying', label: 'Land Surveying' },
  { value: 'benji', label: 'Benji' },
  { value: 'ict', label: 'ICT / Platforms' },
] as const

export const PLAYBOOK_STAGES = [
  { value: 'discovery', label: 'Discovery' },
  { value: 'qualification', label: 'Qualification' },
  { value: 'proposal', label: 'Proposal' },
  { value: 'negotiation', label: 'Negotiation' },
  { value: 'closing', label: 'Closing' },
  { value: 'retention', label: 'Retention / Referral' },
] as const

export const PLAYBOOK_PERSONAS = [
  { value: 'individual_buyer', label: 'Individual buyer' },
  { value: 'diaspora_investor', label: 'Diaspora investor' },
  { value: 'corporate_client', label: 'Corporate client' },
  { value: 'partner_realtor', label: 'Partner / Realtor' },
] as const

export const PLAYBOOK_STATUSES = [
  { value: 'draft', label: 'Draft' },
  { value: 'active', label: 'Active' },
  { value: 'archived', label: 'Archived' },
] as const

export interface SalesPlaybookObjection {
  id: number
  playbook_id: number
  objection: string
  response: string
  sort_order: number
  is_active: boolean
  created_at: string
  updated_at: string
}

export interface SalesPlaybook {
  id: number
  title: string
  division: string
  division_display: string
  stage: string
  stage_display: string
  persona: string
  persona_display: string
  objective: string
  opening_script: string
  questions: string[]
  proof_to_use: string
  primary_cta: string
  exit_criteria: string
  status: 'draft' | 'active' | 'archived'
  branch_id: number | null
  branch_name: string | null
  created_by_id: number | null
  sort_order: number
  created_at: string
  updated_at: string
  objections?: SalesPlaybookObjection[]
}

export interface SalesPlaybookFilters {
  search: string
  division: string
  stage: string
  persona: string
  status: string
}

export interface SalesPlaybookDraft {
  title: string
  division: string
  stage: string
  persona: string
  objective: string
  opening_script: string
  questions: string[]
  proof_to_use: string
  primary_cta: string
  exit_criteria: string
  status: 'draft' | 'active'
}

function query(filters: SalesPlaybookFilters) {
  const params = new URLSearchParams({ limit: '250' })
  if (filters.search) params.set('search', filters.search)
  if (filters.division !== 'all') params.set('division', filters.division)
  if (filters.stage !== 'all') params.set('stage', filters.stage)
  if (filters.persona !== 'all') params.set('persona', filters.persona)
  if (filters.status !== 'all') params.set('status', filters.status)
  return params.toString()
}

const basePath = '/revenue-execution/playbooks'

export const playbooksApi = {
  list: (filters: SalesPlaybookFilters, signal?: AbortSignal) =>
    apiClient.get<{ count: number; playbooks: SalesPlaybook[] }>(`${basePath}?${query(filters)}`, {
      signal,
    }),
  detail: (id: number, signal?: AbortSignal) =>
    apiClient.get<SalesPlaybook>(`${basePath}/${id}`, { signal }),
  create: (input: SalesPlaybookDraft) => apiClient.post<SalesPlaybook>(basePath, input),
  update: (id: number, input: Partial<SalesPlaybookDraft>) =>
    apiClient.patch<SalesPlaybook>(`${basePath}/${id}`, input),
  archive: (id: number) => apiClient.delete<{ detail: string }>(`${basePath}/${id}`),
  createObjection: (id: number, input: { objection: string; response: string }) =>
    apiClient.post<SalesPlaybookObjection>(`${basePath}/${id}/objections`, input),
  updateObjection: (id: number, input: Partial<SalesPlaybookObjection>) =>
    apiClient.patch<SalesPlaybookObjection>(`${basePath}/objections/${id}`, input),
  deactivateObjection: (id: number) =>
    apiClient.delete<{ detail: string }>(`${basePath}/objections/${id}`),
}
