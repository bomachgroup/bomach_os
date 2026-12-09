import { describe, expect, it } from 'vitest'

import { validateLeadControlSearch, validateLeadJournalSearch } from './leads.search'

describe('lead journal search validation', () => {
  it('returns safe defaults for missing or invalid route values', () => {
    expect(validateLeadJournalSearch({ page: '0', status: 'invented', branchId: '-4' })).toEqual({
      q: '',
      status: '',
      division: '',
      source: '',
      branchId: '',
      assignedToId: '',
      dateFrom: '',
      dateTo: '',
      page: 1,
      selectedId: '',
    })
  })

  it('keeps supported filters, valid dates and positive IDs while bounding input', () => {
    const query = 'x'.repeat(140)
    expect(
      validateLeadJournalSearch({
        q: ` ${query} `,
        status: 'dormant',
        division: 'real_estate',
        source: 'website_form',
        branchId: '12',
        assignedToId: 15,
        dateFrom: '2026-12-01',
        dateTo: '2026-12-31',
        page: '3',
        selectedId: '99',
      }),
    ).toEqual({
      q: query.slice(0, 120),
      status: 'dormant',
      division: 'real_estate',
      source: 'website_form',
      branchId: '12',
      assignedToId: '15',
      dateFrom: '2026-12-01',
      dateTo: '2026-12-31',
      page: 3,
      selectedId: '99',
    })
  })

  it('rejects impossible calendar dates and unsafe pagination values', () => {
    expect(
      validateLeadJournalSearch({ dateFrom: '2026-02-30', dateTo: '2026-13-01', page: '2.5' }),
    ).toMatchObject({ dateFrom: '', dateTo: '', page: 1 })
    expect(validateLeadJournalSearch({ page: '900000' }).page).toBe(100_000)
  })
})

describe('lead control search validation', () => {
  it('accepts only current queue filters and safe branch IDs', () => {
    expect(
      validateLeadControlSearch({ filter: 'breach', division: 'agriculture', branchId: '7' }),
    ).toEqual({
      q: '',
      filter: 'breach',
      division: 'agriculture',
      branchId: '7',
      assignedToId: '',
    })
    expect(
      validateLeadControlSearch({ filter: 'last-month', division: 'unknown', branchId: '0' }),
    ).toEqual({
      q: '',
      filter: 'all',
      division: '',
      branchId: '',
      assignedToId: '',
    })
  })
})
