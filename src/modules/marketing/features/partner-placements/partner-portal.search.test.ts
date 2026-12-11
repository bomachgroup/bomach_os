import { describe, expect, it } from 'vitest'

import { validateMarketingPartnerPortalSearch } from './partner-portal.search'

describe('Marketing partner portal URL state', () => {
  it('accepts task and report ids from staff notifications', () => {
    expect(validateMarketingPartnerPortalSearch({ task_id: '32', report_id: '88' })).toEqual({
      taskId: 32,
      reportId: 88,
    })
  })

  it('drops malformed or non-positive ids', () => {
    expect(validateMarketingPartnerPortalSearch({ task_id: '0', report_id: '../88' })).toEqual({
      taskId: undefined,
      reportId: undefined,
    })
  })
})
