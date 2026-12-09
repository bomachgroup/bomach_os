import { describe, expect, it } from 'vitest'

import { validateLeadDraft, type LeadDraft } from './new-lead.validation'

const validDraft: LeadDraft = {
  fullName: 'Synthetic Lead',
  phone: '08036656173',
  email: 'lead@example.test',
  location: 'Enugu',
  division: 'real_estate',
  source: 'website_form',
  campaignId: '',
  branchId: '',
  assignedToId: '',
  budgetRange: '',
  estimatedValue: '',
  notes: '',
  nextAction: '',
  followUpDate: '',
  followUpTime: '',
}

describe('new lead form validation', () => {
  it.each(['08036656173', '+234 803 665 6173', '+1 (415) 555-2671'])(
    'accepts a formatted phone number: %s',
    (phone) => {
      expect(validateLeadDraft({ ...validDraft, phone }).phone).toBeUndefined()
    },
  )

  it.each(['123', 'abc 123 4567', '234+8036656173', '1234567890123456'])(
    'rejects an invalid phone number: %s',
    (phone) => {
      expect(validateLeadDraft({ ...validDraft, phone }).phone).toBe(
        'Enter a valid phone number with 7 to 15 digits.',
      )
    },
  )

  it('requires a complete follow-up date and time pair', () => {
    const errors = validateLeadDraft({ ...validDraft, followUpDate: '2026-12-08' })
    expect(errors.followUpDate).toBe('Choose both a date and time, or leave both blank.')
    expect(errors.followUpTime).toBe('Choose both a date and time, or leave both blank.')
  })

  it('rejects negative or over-precision estimated values', () => {
    expect(validateLeadDraft({ ...validDraft, estimatedValue: '-1' }).estimatedValue).toBe(
      'Enter a non-negative amount with up to two decimal places.',
    )
    expect(validateLeadDraft({ ...validDraft, estimatedValue: '100.001' }).estimatedValue).toBe(
      'Enter a non-negative amount with up to two decimal places.',
    )
  })
})
