import { queryOptions } from '@tanstack/react-query'

import { DATA_FRESHNESS_MS } from '@/shared/query/freshness'
import { marketingApprovalsApi } from './approvals.api'

export const marketingApprovalsKeys = {
  all: ['marketing', 'approvals'] as const,
  list: (
    userId: number,
    filters: { queue: string; status: string; type: string; branchId: string; search: string },
  ) => [...marketingApprovalsKeys.all, userId, filters] as const,
}

export const marketingApprovalsQueries = {
  list: (
    userId: number,
    filters: { queue: string; status: string; type: string; branchId: string; search: string },
  ) =>
    queryOptions({
      queryKey: marketingApprovalsKeys.list(userId, filters),
      queryFn: ({ signal }) => marketingApprovalsApi.list(filters, signal),
      staleTime: DATA_FRESHNESS_MS.standard,
      refetchOnWindowFocus: true,
      refetchOnReconnect: true,
      retry: 1,
    }),
}
