import { queryOptions } from '@tanstack/react-query'

import { DATA_FRESHNESS_MS } from '@/shared/query/freshness'
import { playbooksApi, type SalesPlaybookFilters } from './playbooks.api'

export const playbookKeys = {
  all: ['marketing', 'sales-playbooks'] as const,
  scoped: (userId: number, employeeId: string) =>
    [...playbookKeys.all, userId, employeeId] as const,
  lists: (userId: number, employeeId: string) =>
    [...playbookKeys.scoped(userId, employeeId), 'list'] as const,
  list: (userId: number, employeeId: string, filters: SalesPlaybookFilters) =>
    [...playbookKeys.lists(userId, employeeId), filters] as const,
  details: (userId: number, employeeId: string) =>
    [...playbookKeys.scoped(userId, employeeId), 'detail'] as const,
  detail: (userId: number, employeeId: string, id: number) =>
    [...playbookKeys.details(userId, employeeId), id] as const,
}

export const playbookQueries = {
  list: (userId: number, employeeId: string, filters: SalesPlaybookFilters) =>
    queryOptions({
      queryKey: playbookKeys.list(userId, employeeId, filters),
      queryFn: ({ signal }) => playbooksApi.list(filters, signal),
      staleTime: DATA_FRESHNESS_MS.standard,
      refetchOnWindowFocus: true,
      refetchOnReconnect: true,
      retry: 1,
      placeholderData: (previous) => previous,
    }),
  detail: (userId: number, employeeId: string, id: number) =>
    queryOptions({
      queryKey: playbookKeys.detail(userId, employeeId, id),
      queryFn: ({ signal }) => playbooksApi.detail(id, signal),
      staleTime: DATA_FRESHNESS_MS.reference,
      refetchOnWindowFocus: true,
      refetchOnReconnect: true,
      retry: 1,
    }),
}
