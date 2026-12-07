import { queryOptions } from '@tanstack/react-query'

import { DATA_FRESHNESS_MS } from '@/shared/query/freshness'
import {
  marketingPerformanceApi,
  type ForecastParams,
  type PerformancePeriodParams,
} from './performance.api'

export const marketingPerformanceQueryKeys = {
  all: ['marketing-performance'] as const,
  scoped: (userId: number, scopeKey: string) =>
    [...marketingPerformanceQueryKeys.all, userId, scopeKey] as const,
  objectives: (userId: number, scopeKey: string, params: PerformancePeriodParams) =>
    [...marketingPerformanceQueryKeys.scoped(userId, scopeKey), 'objectives', params] as const,
  forecast: (userId: number, scopeKey: string, params: ForecastParams) =>
    [...marketingPerformanceQueryKeys.scoped(userId, scopeKey), 'forecast', params] as const,
  analytics: (userId: number, scopeKey: string, params: PerformancePeriodParams) =>
    [...marketingPerformanceQueryKeys.scoped(userId, scopeKey), 'analytics', params] as const,
}

const standardRefresh = {
  staleTime: DATA_FRESHNESS_MS.standard,
  refetchOnWindowFocus: true,
  refetchOnReconnect: true,
  retry: 1,
} as const

export const marketingPerformanceQueries = {
  objectives: (userId: number, scopeKey: string, params: PerformancePeriodParams) =>
    queryOptions({
      queryKey: marketingPerformanceQueryKeys.objectives(userId, scopeKey, params),
      queryFn: ({ signal }) => marketingPerformanceApi.objectives(params, signal),
      ...standardRefresh,
      placeholderData: (previous) => previous,
    }),
  forecast: (userId: number, scopeKey: string, params: ForecastParams) =>
    queryOptions({
      queryKey: marketingPerformanceQueryKeys.forecast(userId, scopeKey, params),
      queryFn: ({ signal }) => marketingPerformanceApi.forecast(params, signal),
      ...standardRefresh,
      placeholderData: (previous) => previous,
    }),
  analytics: (userId: number, scopeKey: string, params: PerformancePeriodParams) =>
    queryOptions({
      queryKey: marketingPerformanceQueryKeys.analytics(userId, scopeKey, params),
      queryFn: ({ signal }) => marketingPerformanceApi.analytics(params, signal),
      ...standardRefresh,
      placeholderData: (previous) => previous,
    }),
}
