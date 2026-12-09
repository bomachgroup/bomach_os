import { queryOptions } from '@tanstack/react-query'

import { DATA_FRESHNESS_MS } from '@/shared/query/freshness'
import { revenueExecutionApi } from './revenue-execution.api'

export const revenueExecutionQueryKeys = {
  all: ['marketing', 'revenue-execution'] as const,
  scope: (userId: number, scopeKey: string) =>
    [...revenueExecutionQueryKeys.all, userId, scopeKey, 'scope'] as const,
  staff: (userId: number, scopeKey: string, branchId: number | null) =>
    [...revenueExecutionQueryKeys.all, userId, scopeKey, 'staff', branchId] as const,
  templates: (userId: number, scopeKey: string, branchId: number | null) =>
    [...revenueExecutionQueryKeys.all, userId, scopeKey, 'templates', branchId] as const,
  day: (userId: number, scopeKey: string, date: string, branchId: number | null) =>
    [...revenueExecutionQueryKeys.all, userId, scopeKey, 'day', date, branchId] as const,
  summary: (userId: number, scopeKey: string, date: string, branchId: number | null) =>
    [...revenueExecutionQueryKeys.all, userId, scopeKey, 'summary', date, branchId] as const,
  monthly: (userId: number, scopeKey: string, month: string, branchId: number | null) =>
    [...revenueExecutionQueryKeys.all, userId, scopeKey, 'monthly', month, branchId] as const,
  speedToLead: (userId: number, scopeKey: string, branchId: number | null) =>
    [...revenueExecutionQueryKeys.all, userId, scopeKey, 'speed-to-lead', branchId] as const,
  scorecard: (userId: number, scopeKey: string, date: string, branchId: number | null) =>
    [...revenueExecutionQueryKeys.all, userId, scopeKey, 'scorecard', date, branchId] as const,
  plans: (userId: number, scopeKey: string, branchId: number | null) =>
    [...revenueExecutionQueryKeys.all, userId, scopeKey, 'plans', branchId] as const,
  plan: (userId: number, scopeKey: string, planId: number) =>
    [...revenueExecutionQueryKeys.all, userId, scopeKey, 'plan', planId] as const,
  dailyHistory: (userId: number, scopeKey: string, actionId: number) =>
    [...revenueExecutionQueryKeys.all, userId, scopeKey, 'daily-history', actionId] as const,
  turnaroundHistory: (userId: number, scopeKey: string, actionId: number) =>
    [...revenueExecutionQueryKeys.all, userId, scopeKey, 'turnaround-history', actionId] as const,
}

const standardRefresh = {
  staleTime: DATA_FRESHNESS_MS.standard,
  refetchOnWindowFocus: true,
  refetchOnReconnect: true,
  retry: 1,
} as const

export const revenueExecutionQueries = {
  scope: (userId: number, scopeKey: string) =>
    queryOptions({
      queryKey: revenueExecutionQueryKeys.scope(userId, scopeKey),
      queryFn: ({ signal }) => revenueExecutionApi.scope(signal),
      ...standardRefresh,
    }),
  staff: (userId: number, scopeKey: string, branchId: number | null) =>
    queryOptions({
      queryKey: revenueExecutionQueryKeys.staff(userId, scopeKey, branchId),
      queryFn: ({ signal }) => revenueExecutionApi.staffChoices(branchId, signal),
      ...standardRefresh,
    }),
  templates: (userId: number, scopeKey: string, branchId: number | null) =>
    queryOptions({
      queryKey: revenueExecutionQueryKeys.templates(userId, scopeKey, branchId),
      queryFn: ({ signal }) => revenueExecutionApi.templates(branchId, signal),
      ...standardRefresh,
    }),
  plans: (userId: number, scopeKey: string, branchId: number | null) =>
    queryOptions({
      queryKey: revenueExecutionQueryKeys.plans(userId, scopeKey, branchId),
      queryFn: ({ signal }) => revenueExecutionApi.plans(branchId, signal),
      ...standardRefresh,
    }),
}
