function validDate(value: unknown): string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return ''
  const date = new Date(`${value}T00:00:00Z`)
  return Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value ? '' : value
}

function validBranch(value: unknown): string {
  if (value === 'company') return value
  if (typeof value === 'number' && Number.isInteger(value) && value > 0) return String(value)
  if (typeof value === 'string' && /^\d+$/.test(value) && Number(value) > 0) return value
  return ''
}

function validId(value: unknown): number {
  const id = typeof value === 'number' ? value : Number(value)
  return Number.isInteger(id) && id > 0 ? id : 0
}

export interface DailyExecutionSearch {
  date: string
  branchId: string
}

export interface TurnaroundSearch {
  branchId: string
  planId: number
}

export function validateDailyExecutionSearch(
  search: Record<string, unknown>,
): DailyExecutionSearch {
  return {
    date: validDate(search.date),
    branchId: validBranch(search.branchId),
  }
}

export function validateTurnaroundSearch(search: Record<string, unknown>): TurnaroundSearch {
  return {
    branchId: validBranch(search.branchId),
    planId: validId(search.planId),
  }
}
