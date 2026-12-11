import { queryOptions } from '@tanstack/react-query'

import { DATA_FRESHNESS_MS } from '@/shared/query/freshness'
import { coachingApi, type CoachingSessionParams } from './coaching.api'

export const coachingKeys = {
  all: ['marketing', 'coaching'] as const,
  scoped: (userId: number, employeeId: string) =>
    [...coachingKeys.all, userId, employeeId] as const,
  sessionsList: (userId: number, employeeId: string) =>
    [...coachingKeys.scoped(userId, employeeId), 'sessions'] as const,
  sessions: (userId: number, employeeId: string, params: CoachingSessionParams) =>
    [...coachingKeys.sessionsList(userId, employeeId), params] as const,
  kpis: (userId: number, employeeId: string, period: string) =>
    [...coachingKeys.scoped(userId, employeeId), 'kpis', period] as const,
  skills: (userId: number, employeeId: string, period: string) =>
    [...coachingKeys.scoped(userId, employeeId), 'skills', period] as const,
  drills: (userId: number, employeeId: string) =>
    [...coachingKeys.scoped(userId, employeeId), 'drills'] as const,
  staff: (userId: number, employeeId: string) =>
    [...coachingKeys.scoped(userId, employeeId), 'staff'] as const,
}

export const coachingQueries = {
  sessions: (userId: number, employeeId: string, params: CoachingSessionParams) =>
    queryOptions({
      queryKey: coachingKeys.sessions(userId, employeeId, params),
      queryFn: ({ signal }) => coachingApi.sessions(params, signal),
      staleTime: DATA_FRESHNESS_MS.standard,
      refetchOnWindowFocus: true,
      refetchOnReconnect: true,
      retry: 1,
      placeholderData: (previous) => previous,
    }),
  kpis: (userId: number, employeeId: string, period: string) =>
    queryOptions({
      queryKey: coachingKeys.kpis(userId, employeeId, period),
      queryFn: ({ signal }) => coachingApi.kpis(period, signal),
      staleTime: DATA_FRESHNESS_MS.standard,
      refetchOnWindowFocus: true,
      refetchOnReconnect: true,
      retry: 1,
    }),
  skills: (userId: number, employeeId: string, period: string) =>
    queryOptions({
      queryKey: coachingKeys.skills(userId, employeeId, period),
      queryFn: ({ signal }) => coachingApi.skills(period, signal),
      staleTime: DATA_FRESHNESS_MS.history,
      refetchOnWindowFocus: true,
      refetchOnReconnect: true,
      retry: 1,
      placeholderData: (previous) => previous,
    }),
  drills: (userId: number, employeeId: string) =>
    queryOptions({
      queryKey: coachingKeys.drills(userId, employeeId),
      queryFn: ({ signal }) => coachingApi.drills(signal),
      staleTime: DATA_FRESHNESS_MS.reference,
      refetchOnWindowFocus: true,
      refetchOnReconnect: true,
      retry: 1,
      placeholderData: (previous) => previous,
    }),
  staff: (userId: number, employeeId: string) =>
    queryOptions({
      queryKey: coachingKeys.staff(userId, employeeId),
      queryFn: ({ signal }) => coachingApi.staff(signal),
      staleTime: DATA_FRESHNESS_MS.reference,
      refetchOnWindowFocus: true,
      refetchOnReconnect: true,
      retry: 1,
    }),
}
