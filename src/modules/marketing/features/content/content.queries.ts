import { queryOptions } from '@tanstack/react-query'

import { DATA_FRESHNESS_MS } from '@/shared/query/freshness'
import { marketingContentApi } from './content.api'

export const marketingContentQueryKeys = {
  all: ['marketing-content'] as const,
  scoped: (userId: number, scopeKey: string) =>
    [...marketingContentQueryKeys.all, userId, scopeKey] as const,
  calendar: (
    userId: number,
    scopeKey: string,
    params: Record<string, string | number | undefined>,
  ) => [...marketingContentQueryKeys.scoped(userId, scopeKey), 'calendar', params] as const,
  media: (userId: number, scopeKey: string, params: Record<string, string | number | undefined>) =>
    [...marketingContentQueryKeys.scoped(userId, scopeKey), 'media', params] as const,
  contents: (
    userId: number,
    scopeKey: string,
    params: Record<string, string | number | boolean | undefined>,
  ) => [...marketingContentQueryKeys.scoped(userId, scopeKey), 'contents', params] as const,
  emailAudiences: (userId: number, scopeKey: string) =>
    [...marketingContentQueryKeys.scoped(userId, scopeKey), 'email-audiences'] as const,
  emailCampaigns: (
    userId: number,
    scopeKey: string,
    params: Record<string, string | number | undefined>,
  ) => [...marketingContentQueryKeys.scoped(userId, scopeKey), 'email-campaigns', params] as const,
  emailCampaign: (userId: number, scopeKey: string, campaignId: number) =>
    [...marketingContentQueryKeys.scoped(userId, scopeKey), 'email-campaign', campaignId] as const,
}

const standard = {
  staleTime: DATA_FRESHNESS_MS.standard,
  refetchOnWindowFocus: true,
  refetchOnReconnect: true,
  retry: 1,
} as const

export const marketingContentQueries = {
  calendar: (
    userId: number,
    scopeKey: string,
    params: Record<string, string | number | undefined>,
  ) =>
    queryOptions({
      queryKey: marketingContentQueryKeys.calendar(userId, scopeKey, params),
      queryFn: ({ signal }) => marketingContentApi.calendar(params, signal),
      ...standard,
      placeholderData: (previous) => previous,
    }),
  media: (userId: number, scopeKey: string, params: Record<string, string | number | undefined>) =>
    queryOptions({
      queryKey: marketingContentQueryKeys.media(userId, scopeKey, params),
      queryFn: ({ signal }) => marketingContentApi.media(params, signal),
      ...standard,
      placeholderData: (previous) => previous,
    }),
  contents: (
    userId: number,
    scopeKey: string,
    params: Record<string, string | number | boolean | undefined>,
  ) =>
    queryOptions({
      queryKey: marketingContentQueryKeys.contents(userId, scopeKey, params),
      queryFn: ({ signal }) => marketingContentApi.contents(params, signal),
      ...standard,
      placeholderData: (previous) => previous,
    }),
  emailAudiences: (userId: number, scopeKey: string) =>
    queryOptions({
      queryKey: marketingContentQueryKeys.emailAudiences(userId, scopeKey),
      queryFn: ({ signal }) => marketingContentApi.emailAudiences(undefined, signal),
      staleTime: DATA_FRESHNESS_MS.reference,
      refetchOnWindowFocus: true,
      refetchOnReconnect: true,
      retry: 1,
    }),
  emailCampaigns: (
    userId: number,
    scopeKey: string,
    params: Record<string, string | number | undefined>,
  ) =>
    queryOptions({
      queryKey: marketingContentQueryKeys.emailCampaigns(userId, scopeKey, params),
      queryFn: ({ signal }) => marketingContentApi.emailCampaigns(params, signal),
      staleTime: DATA_FRESHNESS_MS.history,
      refetchOnWindowFocus: true,
      refetchOnReconnect: true,
      retry: 1,
    }),
  emailCampaign: (userId: number, scopeKey: string, campaignId: number) =>
    queryOptions({
      queryKey: marketingContentQueryKeys.emailCampaign(userId, scopeKey, campaignId),
      queryFn: ({ signal }) => marketingContentApi.emailCampaign(campaignId, signal),
      staleTime: DATA_FRESHNESS_MS.history,
      refetchOnWindowFocus: true,
      refetchOnReconnect: true,
      retry: 1,
    }),
}
