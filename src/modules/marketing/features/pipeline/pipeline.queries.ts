import { queryOptions } from '@tanstack/react-query'

import { DATA_FRESHNESS_MS } from '@/shared/query/freshness'
import { marketingPipelineApi, type PipelineSearchParams } from './pipeline.api'

export const marketingPipelineQueryKeys = {
  all: ['marketing-pipeline'] as const,
  scoped: (userId: number, employeeId: string) =>
    [...marketingPipelineQueryKeys.all, userId, employeeId] as const,
  lists: (userId: number, employeeId: string) =>
    [...marketingPipelineQueryKeys.scoped(userId, employeeId), 'list'] as const,
  list: (userId: number, employeeId: string, params: PipelineSearchParams) =>
    [...marketingPipelineQueryKeys.lists(userId, employeeId), params] as const,
  details: (userId: number, employeeId: string) =>
    [...marketingPipelineQueryKeys.scoped(userId, employeeId), 'detail'] as const,
  detail: (userId: number, employeeId: string, leadId: number) =>
    [...marketingPipelineQueryKeys.details(userId, employeeId), leadId] as const,
}

const standardRefresh = {
  staleTime: DATA_FRESHNESS_MS.standard,
  refetchOnWindowFocus: true,
  refetchOnReconnect: true,
  retry: 1,
} as const

export const marketingPipelineQueries = {
  list: (userId: number, employeeId: string, params: PipelineSearchParams) =>
    queryOptions({
      queryKey: marketingPipelineQueryKeys.list(userId, employeeId, params),
      queryFn: ({ signal }) => marketingPipelineApi.pipeline(params, signal),
      ...standardRefresh,
      placeholderData: (previous) => previous,
    }),
  detail: (userId: number, employeeId: string, leadId: number) =>
    queryOptions({
      queryKey: marketingPipelineQueryKeys.detail(userId, employeeId, leadId),
      queryFn: ({ signal }) => marketingPipelineApi.detail(leadId, signal),
      ...standardRefresh,
    }),
}
