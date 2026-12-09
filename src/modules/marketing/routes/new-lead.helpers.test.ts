import { describe, expect, it } from 'vitest'

import type { LeadRoutingOptionsDto, MarketingCampaignOptionDto } from '../features/leads/leads.api'
import { getAvailableLeadAssignees, leadRegistrationErrorMessage } from './new-lead.helpers'

const assignees: LeadRoutingOptionsDto['assignees'] = [
  { id: 10, name: 'Campaign responder', branch_id: 2 },
  { id: 11, name: 'Other responder', branch_id: 2 },
  { id: 12, name: 'Company-wide responder', branch_id: null },
  { id: 13, name: 'Different branch', branch_id: 3 },
]

const campaigns: MarketingCampaignOptionDto[] = [
  {
    id: 5,
    name: 'Fortress City',
    status: 'active',
    responder_employee_ids: [10],
    created_by_employee_id: 12,
  },
  {
    id: 6,
    name: 'Unassigned campaign',
    status: 'active',
    responder_employee_ids: [],
    created_by_employee_id: 11,
  },
]

describe('new lead assignment choices', () => {
  it('keeps the branch-scoped assignee list when no campaign is selected', () => {
    expect(getAvailableLeadAssignees(assignees, campaigns, '', '2').map(({ id }) => id)).toEqual([
      10, 11, 12,
    ])
  })

  it('limits campaign leads to configured responders and the selected branch', () => {
    expect(getAvailableLeadAssignees(assignees, campaigns, '5', '2').map(({ id }) => id)).toEqual([
      10,
    ])
  })

  it('allows the eligible creator fallback only when no responders are configured', () => {
    expect(getAvailableLeadAssignees(assignees, campaigns, '6', '').map(({ id }) => id)).toEqual([
      11,
    ])
  })

  it('does not offer generic assignees when selected campaign details are unavailable', () => {
    expect(getAvailableLeadAssignees(assignees, [], '5', '').map(({ id }) => id)).toEqual([])
  })
})

describe('new lead server validation messages', () => {
  it('explains campaign responder restrictions without exposing API field names', () => {
    expect(
      leadRegistrationErrorMessage(
        'assigned_to_id: Campaign leads can only be assigned to an eligible configured responder.',
      ),
    ).toBe('Choose a responder configured for this campaign, or leave the lead unassigned.')
  })

  it('explains an unconfigured campaign and preserves unrelated server errors', () => {
    expect(
      leadRegistrationErrorMessage(
        'Configure an eligible campaign responder before assigning this campaign lead.',
      ),
    ).toContain('Leave the lead unassigned')
    expect(leadRegistrationErrorMessage('The phone number is already in use.')).toBe(
      'The phone number is already in use.',
    )
  })
})
