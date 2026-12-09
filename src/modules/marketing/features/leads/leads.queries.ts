import { queryOptions } from '@tanstack/react-query'

import { DATA_FRESHNESS_MS } from '@/shared/query/freshness'
import { marketingPipelineApi } from '../pipeline/pipeline.api'
import { marketingPipelineQueryKeys } from '../pipeline/pipeline.queries'
import { marketingLeadsApi, type LeadListParams, type LeadListSearchParams } from './leads.api'

export const marketingLeadsQueryKeys = {
  all: ['marketing-leads'] as const,
  user: (userId: number, employeeId: string) =>
    [...marketingLeadsQueryKeys.all, userId, employeeId] as const,
  lists: (userId: number, employeeId: string) =>
    [...marketingLeadsQueryKeys.user(userId, employeeId), 'list'] as const,
  list: (userId: number, employeeId: string, params: LeadListParams) =>
    [...marketingLeadsQueryKeys.lists(userId, employeeId), params] as const,
  details: (userId: number, employeeId: string) =>
    marketingPipelineQueryKeys.details(userId, employeeId),
  detail: (userId: number, employeeId: string, leadId: number) =>
    marketingPipelineQueryKeys.detail(userId, employeeId, leadId),
  controls: (userId: number, employeeId: string) =>
    [...marketingLeadsQueryKeys.user(userId, employeeId), 'control'] as const,
  control: (userId: number, employeeId: string, params: LeadListSearchParams) =>
    [...marketingLeadsQueryKeys.controls(userId, employeeId), params] as const,
  assignmentHistory: (userId: number, employeeId: string, leadId: number) =>
    [...marketingLeadsQueryKeys.user(userId, employeeId), 'assignment-history', leadId] as const,
  routingOptions: (userId: number, employeeId: string) =>
    [...marketingLeadsQueryKeys.user(userId, employeeId), 'routing-options'] as const,
  campaigns: (userId: number, employeeId: string) =>
    [...marketingLeadsQueryKeys.user(userId, employeeId), 'campaign-options'] as const,
}

const standardRefresh = {
  staleTime: DATA_FRESHNESS_MS.standard,
  refetchOnWindowFocus: true,
  refetchOnReconnect: true,
  retry: 1,
} as const

export const marketingLeadsQueries = {
  list: (userId: number, employeeId: string, params: LeadListParams) =>
    queryOptions({
      queryKey: marketingLeadsQueryKeys.list(userId, employeeId, params),
      queryFn: ({ signal }) => marketingLeadsApi.list(params, signal),
      ...standardRefresh,
      placeholderData: (previous) => previous,
    }),
  detail: (userId: number, employeeId: string, leadId: number) =>
    queryOptions({
      queryKey: marketingLeadsQueryKeys.detail(userId, employeeId, leadId),
      queryFn: ({ signal }) => marketingPipelineApi.detail(leadId, signal),
      ...standardRefresh,
    }),
  control: (userId: number, employeeId: string, params: LeadListSearchParams) =>
    queryOptions({
      queryKey: marketingLeadsQueryKeys.control(userId, employeeId, params),
      queryFn: ({ signal }) => marketingLeadsApi.control(params, signal),
      staleTime: DATA_FRESHNESS_MS.live,
      refetchOnWindowFocus: true,
      refetchOnReconnect: true,
      retry: 1,
      placeholderData: (previous) => previous,
    }),
  assignmentHistory: (userId: number, employeeId: string, leadId: number) =>
    queryOptions({
      queryKey: marketingLeadsQueryKeys.assignmentHistory(userId, employeeId, leadId),
      queryFn: ({ signal }) => marketingLeadsApi.assignmentHistory(leadId, signal),
      staleTime: DATA_FRESHNESS_MS.history,
      refetchOnWindowFocus: true,
      refetchOnReconnect: true,
      retry: 1,
    }),
  routingOptions: (userId: number, employeeId: string) =>
    queryOptions({
      queryKey: marketingLeadsQueryKeys.routingOptions(userId, employeeId),
      queryFn: ({ signal }) => marketingLeadsApi.routingOptions(signal),
      staleTime: DATA_FRESHNESS_MS.reference,
      refetchOnWindowFocus: true,
      refetchOnReconnect: true,
      retry: 1,
    }),
  campaigns: (userId: number, employeeId: string) =>
    queryOptions({
      queryKey: marketingLeadsQueryKeys.campaigns(userId, employeeId),
      queryFn: ({ signal }) => marketingLeadsApi.campaigns(signal),
      staleTime: DATA_FRESHNESS_MS.reference,
      refetchOnWindowFocus: true,
      refetchOnReconnect: true,
      retry: 1,
    }),
}
