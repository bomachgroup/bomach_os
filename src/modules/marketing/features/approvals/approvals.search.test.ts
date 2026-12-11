import { describe, expect, it } from 'vitest'

import { validateMarketingApprovalsSearch } from './approvals.search'

describe('Marketing approval URL state', () => {
  it('accepts a positive review id from notification links', () => {
    expect(validateMarketingApprovalsSearch({ review_id: '501', type: 'partner_report' })).toEqual({
      queue: 'mine',
      status: 'pending',
      type: 'partner_report',
      branchId: 'all',
      search: '',
      reviewId: 501,
    })
  })

  it('ignores invalid or unsafe review ids', () => {
    for (const review_id of ['0', '-1', '1.5', 'invalid', '9007199254740992']) {
      expect(validateMarketingApprovalsSearch({ review_id }).reviewId).toBeUndefined()
    }
  })
})
