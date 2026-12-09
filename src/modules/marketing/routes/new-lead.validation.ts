import type { LeadDivision, LeadSource } from '../features/leads/leads.api'

export type LeadDraft = {
  fullName: string
  phone: string
  email: string
  location: string
  division: LeadDivision
  source: LeadSource
  campaignId: string
  branchId: string
  assignedToId: string
  budgetRange: string
  estimatedValue: string
  notes: string
  nextAction: string
  followUpDate: string
  followUpTime: string
}

export function validateLeadDraft(values: LeadDraft): Partial<Record<keyof LeadDraft, string>> {
  const errors: Partial<Record<keyof LeadDraft, string>> = {}
  const name = values.fullName.trim()
  if (name.length < 2) errors.fullName = 'Enter the lead’s full name.'
  else if (name.length > 200) errors.fullName = 'Use 200 characters or fewer.'
  const phone = values.phone.trim()
  if (!phone) errors.phone = 'Enter a phone number.'
  else if (phone.length > 20) errors.phone = 'Use 20 characters or fewer.'
  else if (
    !/^\+?[\d().\-\s]+$/.test(phone) ||
    phone.replace(/\D/g, '').length < 7 ||
    phone.replace(/\D/g, '').length > 15
  ) {
    errors.phone = 'Enter a valid phone number with 7 to 15 digits.'
  }
  if (values.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email.trim())) {
    errors.email = 'Enter a valid email address.'
  }
  if (values.location.trim().length > 255) errors.location = 'Use 255 characters or fewer.'
  if (values.budgetRange.trim().length > 100) errors.budgetRange = 'Use 100 characters or fewer.'
  if (values.nextAction.trim().length > 255) errors.nextAction = 'Use 255 characters or fewer.'
  const amount = values.estimatedValue.trim()
  if (amount && !/^\d{1,13}(?:\.\d{1,2})?$/.test(amount)) {
    errors.estimatedValue = 'Enter a non-negative amount with up to two decimal places.'
  }
  if (Boolean(values.followUpDate) !== Boolean(values.followUpTime)) {
    errors.followUpDate = 'Choose both a date and time, or leave both blank.'
    errors.followUpTime = 'Choose both a date and time, or leave both blank.'
  }
  return errors
}
