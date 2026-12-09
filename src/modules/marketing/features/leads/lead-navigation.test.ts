import { describe, expect, it } from 'vitest'

import {
  createLeadReturnContext,
  resolveLeadReturnContext,
  validateLeadDetailSearch,
} from './lead-navigation'

describe('lead detail return destination', () => {
  it('restores the journal filters and page that opened the lead', () => {
    const context = createLeadReturnContext('/marketing/lead-journal', {
      q: 'Amina',
      status: 'qualified',
      division: 'real_estate',
      source: 'referral',
      page: 3,
    })

    expect(resolveLeadReturnContext(context)).toMatchObject({
      path: '/marketing/lead-journal',
      search: {
        q: 'Amina',
        status: 'qualified',
        division: 'real_estate',
        source: 'referral',
        page: 3,
      },
    })
  })

  it('accepts only known in-app destinations and falls back to the pipeline', () => {
    expect(resolveLeadReturnContext(JSON.stringify({ path: 'https://example.com' }))).toMatchObject(
      {
        path: '/marketing/pipeline',
      },
    )
    expect(resolveLeadReturnContext('{not json')).toMatchObject({ path: '/marketing/pipeline' })
    expect(validateLeadDetailSearch({ id: '14', returnTo: 'https://example.com' })).toMatchObject({
      id: '14',
      returnTo: JSON.stringify({ path: '/marketing/pipeline', search: {} }),
    })
  })

  it('preserves the current search state for other supported Marketing origins', () => {
    expect(
      resolveLeadReturnContext(
        createLeadReturnContext('/marketing/lead-control', {
          q: 'Amina',
          filter: 'breach',
          division: 'agriculture',
          branchId: '7',
        }),
      ),
    ).toMatchObject({
      path: '/marketing/lead-control',
      search: { q: 'Amina', filter: 'breach', division: 'agriculture', branchId: '7' },
    })
  })
})
