import { queryOptions } from '@tanstack/react-query'

import { DATA_FRESHNESS_MS } from '@/shared/query/freshness'
import { marketingOverviewApi, type RevenueCommandCenterParams } from './overview.api'

export const marketingOverviewQueryKeys = {
  all: ['marketing-overview'] as const,
  user: (userId: number) => [...marketingOverviewQueryKeys.all, userId] as const,
  commandCenters: (userId: number) =>
    [...marketingOverviewQueryKeys.user(userId), 'command-center'] as const,
  commandCenter: (userId: number, params: RevenueCommandCenterParams) =>
    [...marketingOverviewQueryKeys.commandCenters(userId), params] as const,
  speedToLead: (userId: number) =>
    [...marketingOverviewQueryKeys.user(userId), 'speed-to-lead'] as const,
  activityScorecard: (userId: number) =>
    [...marketingOverviewQueryKeys.user(userId), 'activity-scorecard'] as const,
}

const liveRefresh = {
  staleTime: DATA_FRESHNESS_MS.live,
  refetchOnWindowFocus: true,
  refetchOnReconnect: true,
  retry: 1,
} as const

export const marketingOverviewQueries = {
  commandCenter: (userId: number, params: RevenueCommandCenterParams) =>
    queryOptions({
      queryKey: marketingOverviewQueryKeys.commandCenter(userId, params),
      queryFn: ({ signal }) => marketingOverviewApi.commandCenter(params, signal),
      ...liveRefresh,
    }),
  speedToLead: (userId: number) =>
    queryOptions({
      queryKey: marketingOverviewQueryKeys.speedToLead(userId),
      queryFn: ({ signal }) => marketingOverviewApi.speedToLeadQueue(signal),
      ...liveRefresh,
    }),
  activityScorecard: (userId: number) =>
    queryOptions({
      queryKey: marketingOverviewQueryKeys.activityScorecard(userId),
      queryFn: ({ signal }) => marketingOverviewApi.activityScorecard(signal),
      ...liveRefresh,
    }),
}
