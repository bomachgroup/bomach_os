import { queryOptions } from '@tanstack/react-query'

import { DATA_FRESHNESS_MS } from '@/shared/query/freshness'
import { handoffsApi, type HandoffListParams } from './handoffs.api'

export const handoffKeys = {
  all: ['marketing', 'handoffs'] as const,
  scoped: (userId: number, employeeId: string) => [...handoffKeys.all, userId, employeeId] as const,
  lists: (userId: number, employeeId: string) =>
    [...handoffKeys.scoped(userId, employeeId), 'list'] as const,
  list: (userId: number, employeeId: string, params: HandoffListParams) =>
    [...handoffKeys.lists(userId, employeeId), params] as const,
  detail: (userId: number, employeeId: string, id: number) =>
    [...handoffKeys.scoped(userId, employeeId), 'detail', id] as const,
  options: (userId: number, employeeId: string, search: string, leadId: number | null) =>
    [...handoffKeys.scoped(userId, employeeId), 'options', search, leadId] as const,
}

export const handoffQueries = {
  list: (userId: number, employeeId: string, params: HandoffListParams) =>
    queryOptions({
      queryKey: handoffKeys.list(userId, employeeId, params),
      queryFn: ({ signal }) => handoffsApi.list(params, signal),
      staleTime: DATA_FRESHNESS_MS.live,
      refetchOnWindowFocus: true,
      refetchOnReconnect: true,
      retry: 1,
      placeholderData: (previous) => previous,
    }),
  detail: (userId: number, employeeId: string, id: number) =>
    queryOptions({
      queryKey: handoffKeys.detail(userId, employeeId, id),
      queryFn: ({ signal }) => handoffsApi.detail(id, signal),
      staleTime: DATA_FRESHNESS_MS.live,
      refetchOnWindowFocus: true,
      refetchOnReconnect: true,
      retry: 1,
    }),
  options: (userId: number, employeeId: string, search: string, leadId: number | null) =>
    queryOptions({
      queryKey: handoffKeys.options(userId, employeeId, search, leadId),
      queryFn: ({ signal }) => handoffsApi.options(search, leadId, signal),
      staleTime: DATA_FRESHNESS_MS.reference,
      refetchOnWindowFocus: true,
      refetchOnReconnect: true,
      retry: 1,
    }),
}
