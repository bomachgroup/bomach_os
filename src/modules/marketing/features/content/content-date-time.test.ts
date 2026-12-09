import { describe, expect, it } from 'vitest'

import { localDateFromIso, localDateTimeToIso, localTimeFromIso } from './content-date-time'

describe('content date and time helpers', () => {
  it('keeps an ISO timestamp on the same local date and time when editing it', () => {
    const stored = '2026-12-08T08:05:00.000Z'
    const localDate = localDateFromIso(stored)
    const localTime = localTimeFromIso(stored)

    expect(localDateTimeToIso(localDate, localTime)).toBe(new Date(stored).toISOString())
  })

  it('uses safe values for missing or invalid timestamps', () => {
    expect(localDateFromIso(null)).toBe('')
    expect(localDateFromIso('not-a-date')).toBe('')
    expect(localTimeFromIso(null)).toBe('09:00')
    expect(localTimeFromIso('not-a-date')).toBe('09:00')
    expect(localDateTimeToIso('', '09:00')).toBeNull()
  })
})
