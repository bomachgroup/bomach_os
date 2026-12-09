import { queryOptions } from '@tanstack/react-query'

import { DATA_FRESHNESS_MS } from '@/shared/query/freshness'
import { marketingCampaignsApi, type CampaignListParams } from './campaigns.api'

export const marketingCampaignQueryKeys = {
  all: ['marketing-campaigns'] as const,
  scoped: (userId: number, scopeKey: string) =>
    [...marketingCampaignQueryKeys.all, userId, scopeKey] as const,
  panels: (userId: number, scopeKey: string) =>
    [...marketingCampaignQueryKeys.scoped(userId, scopeKey), 'panel'] as const,
  panel: (userId: number, scopeKey: string, params: CampaignListParams) =>
    [...marketingCampaignQueryKeys.panels(userId, scopeKey), params] as const,
  requests: (userId: number, scopeKey: string, params: { status?: string; search?: string }) =>
    [...marketingCampaignQueryKeys.scoped(userId, scopeKey), 'requests', params] as const,
  routingOptions: (userId: number, scopeKey: string) =>
    [...marketingCampaignQueryKeys.scoped(userId, scopeKey), 'routing-options'] as const,
  workspace: (userId: number, scopeKey: string, campaignId: number) =>
    [...marketingCampaignQueryKeys.scoped(userId, scopeKey), 'workspace', campaignId] as const,
  publicPage: (userId: number, scopeKey: string, campaignId: number) =>
    [...marketingCampaignQueryKeys.scoped(userId, scopeKey), 'public-page', campaignId] as const,
  leadForms: (userId: number, scopeKey: string, campaignId: number) =>
    [...marketingCampaignQueryKeys.scoped(userId, scopeKey), 'lead-forms', campaignId] as const,
  submissions: (userId: number, scopeKey: string, campaignId: number, formId: number) =>
    [
      ...marketingCampaignQueryKeys.scoped(userId, scopeKey),
      'submissions',
      campaignId,
      formId,
    ] as const,
  assignmentHistory: (userId: number, scopeKey: string, campaignId: number, submissionId: number) =>
    [
      ...marketingCampaignQueryKeys.scoped(userId, scopeKey),
      'assignment-history',
      campaignId,
      submissionId,
    ] as const,
}

const standardRefresh = {
  staleTime: DATA_FRESHNESS_MS.standard,
  refetchOnWindowFocus: true,
  refetchOnReconnect: true,
  retry: 1,
} as const

export const marketingCampaignQueries = {
  panel: (userId: number, scopeKey: string, params: CampaignListParams) =>
    queryOptions({
      queryKey: marketingCampaignQueryKeys.panel(userId, scopeKey, params),
      queryFn: ({ signal }) => marketingCampaignsApi.panel(params, signal),
      ...standardRefresh,
      placeholderData: (previous) => previous,
    }),
  requests: (userId: number, scopeKey: string, params: { status?: string; search?: string }) =>
    queryOptions({
      queryKey: marketingCampaignQueryKeys.requests(userId, scopeKey, params),
      queryFn: ({ signal }) => marketingCampaignsApi.requests(params, signal),
      ...standardRefresh,
      placeholderData: (previous) => previous,
    }),
  routingOptions: (userId: number, scopeKey: string) =>
    queryOptions({
      queryKey: marketingCampaignQueryKeys.routingOptions(userId, scopeKey),
      queryFn: ({ signal }) => marketingCampaignsApi.routingOptions(signal),
      staleTime: DATA_FRESHNESS_MS.reference,
      refetchOnWindowFocus: true,
      refetchOnReconnect: true,
      retry: 1,
    }),
  workspace: (userId: number, scopeKey: string, campaignId: number) =>
    queryOptions({
      queryKey: marketingCampaignQueryKeys.workspace(userId, scopeKey, campaignId),
      queryFn: ({ signal }) => marketingCampaignsApi.workspace(campaignId, signal),
      staleTime: DATA_FRESHNESS_MS.history,
      refetchOnWindowFocus: true,
      refetchOnReconnect: true,
      retry: 1,
    }),
  publicPage: (userId: number, scopeKey: string, campaignId: number) =>
    queryOptions({
      queryKey: marketingCampaignQueryKeys.publicPage(userId, scopeKey, campaignId),
      queryFn: ({ signal }) => marketingCampaignsApi.publicPage(campaignId, signal),
      ...standardRefresh,
    }),
  leadForms: (userId: number, scopeKey: string, campaignId: number) =>
    queryOptions({
      queryKey: marketingCampaignQueryKeys.leadForms(userId, scopeKey, campaignId),
      queryFn: ({ signal }) => marketingCampaignsApi.leadForms(campaignId, signal),
      staleTime: DATA_FRESHNESS_MS.reference,
      refetchOnWindowFocus: true,
      refetchOnReconnect: true,
      retry: 1,
    }),
  submissions: (
    userId: number,
    scopeKey: string,
    campaignId: number,
    formId: number,
    params: {
      limit?: number
      offset?: number
      search?: string
      status?: string
      possible_duplicate?: boolean
    },
  ) =>
    queryOptions({
      queryKey: [
        ...marketingCampaignQueryKeys.submissions(userId, scopeKey, campaignId, formId),
        params,
      ],
      queryFn: ({ signal }) =>
        marketingCampaignsApi.submissions(campaignId, formId, params, signal),
      staleTime: DATA_FRESHNESS_MS.history,
      refetchOnWindowFocus: true,
      refetchOnReconnect: true,
      retry: 1,
    }),
  assignmentHistory: (
    userId: number,
    scopeKey: string,
    campaignId: number,
    formId: number,
    submissionId: number,
  ) =>
    queryOptions({
      queryKey: [
        ...marketingCampaignQueryKeys.assignmentHistory(userId, scopeKey, campaignId, submissionId),
        formId,
      ],
      queryFn: ({ signal }) =>
        marketingCampaignsApi.submissionAssignmentHistory(campaignId, formId, submissionId, signal),
      staleTime: DATA_FRESHNESS_MS.history,
      refetchOnWindowFocus: true,
      refetchOnReconnect: true,
      retry: 1,
    }),
}
