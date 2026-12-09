import type { LeadRoutingOptionsDto, MarketingCampaignOptionDto } from '../features/leads/leads.api'

type LeadAssignee = LeadRoutingOptionsDto['assignees'][number]

export function getAvailableLeadAssignees(
  assignees: LeadAssignee[],
  campaigns: MarketingCampaignOptionDto[],
  campaignId: string,
  branchId: string,
): LeadAssignee[] {
  const branchScoped = assignees.filter(
    (employee) =>
      !branchId || employee.branch_id === Number(branchId) || employee.branch_id === null,
  )
  if (!campaignId) return branchScoped

  const campaign = campaigns.find((item) => item.id === Number(campaignId))
  if (!campaign) return []

  const responderIds = campaign.responder_employee_ids ?? []
  const allowedIds = responderIds.length
    ? responderIds
    : campaign.created_by_employee_id
      ? [campaign.created_by_employee_id]
      : []

  return branchScoped.filter((employee) => allowedIds.includes(employee.id))
}

export function leadRegistrationErrorMessage(message: string): string {
  const normalized = message.toLowerCase()

  if (
    normalized.includes('campaign leads can only be assigned to an eligible configured responder')
  ) {
    return 'Choose a responder configured for this campaign, or leave the lead unassigned.'
  }

  if (
    normalized.includes(
      'configure an eligible campaign responder before assigning this campaign lead',
    )
  ) {
    return 'This campaign has no eligible responder. Leave the lead unassigned or ask a campaign manager to configure one.'
  }

  if (normalized.includes("selected employee is not authorized for this lead's branch")) {
    return 'The selected person cannot take leads for this branch. Choose someone authorized for the branch, or leave the lead unassigned.'
  }

  return message
}
