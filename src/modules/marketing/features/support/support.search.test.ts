import { describe, expect, it } from 'vitest'

import { supportPeriodRange, validateMarketingSupportSearch } from './support.search'

describe('marketing support search state', () => {
  it('normalizes unsupported values and clamps invalid pagination', () => {
    expect(
      validateMarketingSupportSearch({
        q: '  access issue  ',
        period: 'year',
        status: 'unknown',
        branchId: '0',
        page: -4,
      }),
    ).toEqual({
      q: 'access issue',
      period: 'week',
      status: 'all',
      source: 'all',
      priority: 'all',
      inquiryType: 'all',
      branchId: '',
      page: 1,
    })
  })

  it.each([
    ['week', '2026-12-03', '2026-12-09'],
    ['month', '2026-11-10', '2026-12-09'],
    ['quarter', '2026-09-11', '2026-12-09'],
  ] as const)('calculates the inclusive %s period in local dates', (period, dateFrom, dateTo) => {
    const range = supportPeriodRange(period, new Date(2026, 11, 9, 12))
    expect(range).toEqual({ dateFrom, dateTo })
  })
})
