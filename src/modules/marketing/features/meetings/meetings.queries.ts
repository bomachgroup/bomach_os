import { queryOptions } from '@tanstack/react-query'

import { DATA_FRESHNESS_MS } from '@/shared/query/freshness'
import { marketingMeetingsApi } from './meetings.api'

export const marketingMeetingsKeys = {
  all: ['marketing', 'meetings'] as const,
  list: (userId: number, filters: { status: string; branchId: string; search: string }) =>
    [...marketingMeetingsKeys.all, userId, 'list', filters] as const,
  detail: (userId: number, id: number) =>
    [...marketingMeetingsKeys.all, userId, 'detail', id] as const,
}

export const marketingMeetingsQueries = {
  list: (userId: number, filters: { status: string; branchId: string; search: string }) =>
    queryOptions({
      queryKey: marketingMeetingsKeys.list(userId, filters),
      queryFn: ({ signal }) => marketingMeetingsApi.list(filters, signal),
      staleTime: DATA_FRESHNESS_MS.standard,
      refetchOnWindowFocus: true,
      refetchOnReconnect: true,
      retry: 1,
    }),
  detail: (userId: number, id: number) =>
    queryOptions({
      queryKey: marketingMeetingsKeys.detail(userId, id),
      queryFn: ({ signal }) => marketingMeetingsApi.detail(id, signal),
      enabled: id > 0,
      staleTime: DATA_FRESHNESS_MS.standard,
      refetchOnWindowFocus: true,
      refetchOnReconnect: true,
      retry: 1,
    }),
}
