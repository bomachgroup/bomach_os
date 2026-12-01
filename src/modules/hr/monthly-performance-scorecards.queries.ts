import { queryOptions } from '@tanstack/react-query'

import { DATA_FRESHNESS_MS } from '@/shared/query/freshness'

import { monthlyPerformanceScorecardsApi } from './monthly-performance-scorecards.api'

export const monthlyPerformanceScorecardKeys = {
  all: ['hr', 'monthly-performance-scorecards'] as const,
  cycles: ['hr', 'monthly-performance-scorecards', 'cycles'] as const,
  mine: (year: number, month: number) =>
    ['hr', 'monthly-performance-scorecards', 'mine', year, month] as const,
  list: (year: number, month: number, status: string) =>
    ['hr', 'monthly-performance-scorecards', 'list', year, month, status] as const,
  employee: (employeeId: number, year: number, month: number) =>
    ['hr', 'monthly-performance-scorecards', 'employee', employeeId, year, month] as const,
  leaderboard: (year: number, month: number) =>
    ['hr', 'monthly-performance-scorecards', 'leaderboard', year, month] as const,
  reviewRequests: (year: number, month: number) =>
    ['hr', 'monthly-performance-scorecards', 'review-requests', year, month] as const,
}

export const performanceCyclesOptions = () =>
  queryOptions({
    queryKey: monthlyPerformanceScorecardKeys.cycles,
    queryFn: ({ signal }) => monthlyPerformanceScorecardsApi.cycles(signal),
    staleTime: DATA_FRESHNESS_MS.reference,
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
  })

export const myMonthlyPerformanceScorecardOptions = (year: number, month: number) =>
  queryOptions({
    queryKey: monthlyPerformanceScorecardKeys.mine(year, month),
    queryFn: ({ signal }) => monthlyPerformanceScorecardsApi.mine(year, month, signal),
    staleTime: DATA_FRESHNESS_MS.history,
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
  })

export const monthlyPerformanceScorecardsListOptions = (
  year: number,
  month: number,
  status = 'all',
) =>
  queryOptions({
    queryKey: monthlyPerformanceScorecardKeys.list(year, month, status),
    queryFn: ({ signal }) =>
      monthlyPerformanceScorecardsApi.list(year, month, status, 100, 0, signal),
    staleTime: DATA_FRESHNESS_MS.standard,
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
  })

export const monthlyPerformanceScorecardOptions = (
  employeeId: number,
  year: number,
  month: number,
) =>
  queryOptions({
    queryKey: monthlyPerformanceScorecardKeys.employee(employeeId, year, month),
    queryFn: ({ signal }) =>
      monthlyPerformanceScorecardsApi.employee(employeeId, year, month, signal),
    staleTime: DATA_FRESHNESS_MS.history,
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
  })

export const monthlyPerformanceLeaderboardOptions = (year: number, month: number) =>
  queryOptions({
    queryKey: monthlyPerformanceScorecardKeys.leaderboard(year, month),
    queryFn: ({ signal }) => monthlyPerformanceScorecardsApi.leaderboard(year, month, signal),
    staleTime: DATA_FRESHNESS_MS.history,
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
  })

export const scorecardReviewRequestsOptions = (year: number, month: number) =>
  queryOptions({
    queryKey: monthlyPerformanceScorecardKeys.reviewRequests(year, month),
    queryFn: ({ signal }) => monthlyPerformanceScorecardsApi.reviewRequests(year, month, signal),
    staleTime: DATA_FRESHNESS_MS.standard,
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
  })
