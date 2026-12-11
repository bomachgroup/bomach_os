import { queryOptions } from '@tanstack/react-query'

import { DATA_FRESHNESS_MS } from '@/shared/query/freshness'
import { teamDirectoryApi, type TeamDirectoryParams } from './team-directory.api'

export const teamDirectoryKeys = {
  all: ['marketing', 'team-directory'] as const,
  user: (userId: number, employeeId: string) =>
    [...teamDirectoryKeys.all, userId, employeeId] as const,
  list: (userId: number, employeeId: string, params: TeamDirectoryParams) =>
    [...teamDirectoryKeys.user(userId, employeeId), 'list', params] as const,
}

export const teamDirectoryQueries = {
  list: (userId: number, employeeId: string, params: TeamDirectoryParams) =>
    queryOptions({
      queryKey: teamDirectoryKeys.list(userId, employeeId, params),
      queryFn: ({ signal }) => teamDirectoryApi.list(params, signal),
      staleTime: DATA_FRESHNESS_MS.standard,
      refetchOnWindowFocus: true,
      refetchOnReconnect: true,
      retry: 1,
      placeholderData: (previous) => previous,
    }),
}
