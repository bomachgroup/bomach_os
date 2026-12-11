import { queryOptions } from '@tanstack/react-query'

import { DATA_FRESHNESS_MS } from '@/shared/query/freshness'
import { marketingSupportApi, type SupportInquiryListParams } from './support.api'

export const marketingSupportQueryKeys = {
  all: ['marketing-support'] as const,
  scoped: (userId: number, employeeId: string) =>
    [...marketingSupportQueryKeys.all, userId, employeeId] as const,
  lists: (userId: number, employeeId: string) =>
    [...marketingSupportQueryKeys.scoped(userId, employeeId), 'list'] as const,
  list: (userId: number, employeeId: string, params: SupportInquiryListParams) =>
    [...marketingSupportQueryKeys.lists(userId, employeeId), params] as const,
  details: (userId: number, employeeId: string) =>
    [...marketingSupportQueryKeys.scoped(userId, employeeId), 'detail'] as const,
  detail: (userId: number, employeeId: string, inquiryId: number) =>
    [...marketingSupportQueryKeys.details(userId, employeeId), inquiryId] as const,
  followUps: (userId: number, employeeId: string, inquiryId: number) =>
    [...marketingSupportQueryKeys.scoped(userId, employeeId), 'follow-ups', inquiryId] as const,
  routingOptions: (userId: number, employeeId: string) =>
    [...marketingSupportQueryKeys.scoped(userId, employeeId), 'routing-options'] as const,
}

export const marketingSupportQueries = {
  list: (userId: number, employeeId: string, params: SupportInquiryListParams) =>
    queryOptions({
      queryKey: marketingSupportQueryKeys.list(userId, employeeId, params),
      queryFn: ({ signal }) => marketingSupportApi.list(params, signal),
      staleTime: DATA_FRESHNESS_MS.live,
      refetchOnWindowFocus: true,
      refetchOnReconnect: true,
      retry: 1,
      placeholderData: (previous) => previous,
    }),
  detail: (userId: number, employeeId: string, inquiryId: number) =>
    queryOptions({
      queryKey: marketingSupportQueryKeys.detail(userId, employeeId, inquiryId),
      queryFn: ({ signal }) => marketingSupportApi.detail(inquiryId, signal),
      staleTime: DATA_FRESHNESS_MS.live,
      refetchOnWindowFocus: true,
      refetchOnReconnect: true,
      retry: 1,
    }),
  followUps: (userId: number, employeeId: string, inquiryId: number) =>
    queryOptions({
      queryKey: marketingSupportQueryKeys.followUps(userId, employeeId, inquiryId),
      queryFn: ({ signal }) => marketingSupportApi.followUps(inquiryId, signal),
      staleTime: DATA_FRESHNESS_MS.live,
      refetchOnWindowFocus: true,
      refetchOnReconnect: true,
      retry: 1,
    }),
  routingOptions: (userId: number, employeeId: string) =>
    queryOptions({
      queryKey: marketingSupportQueryKeys.routingOptions(userId, employeeId),
      queryFn: ({ signal }) => marketingSupportApi.routingOptions(signal),
      staleTime: DATA_FRESHNESS_MS.reference,
      refetchOnWindowFocus: true,
      refetchOnReconnect: true,
      retry: 1,
    }),
}
