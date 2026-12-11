import { apiClient } from '@/shared/api/api-client'

export interface TeamDirectoryMember {
  id: number
  user_id: number
  employee_id: string
  full_name: string
  email: string
  phone_number: string | null
  designation: string
  employment_type: string
  employment_status: string
  is_active: boolean
  branch_id: number | null
  branch_name: string | null
  department_id: number | null
  department_name: string | null
  role_id: number | null
  role_name: string | null
  location: string
  profile_picture: string | null
}

export interface TeamDirectoryResult {
  total: number
  limit: number
  offset: number
  items: TeamDirectoryMember[]
  departments: Array<{ id: number; name: string }>
}

export interface TeamDirectoryParams {
  search: string
  departmentId: string
  status: 'all' | 'active' | 'inactive'
  limit: number
  offset: number
}

export const teamDirectoryApi = {
  list: (params: TeamDirectoryParams, signal?: AbortSignal) => {
    const query = new URLSearchParams({
      limit: String(params.limit),
      offset: String(params.offset),
    })
    if (params.search) query.set('search', params.search)
    if (params.departmentId) query.set('department_id', params.departmentId)
    if (params.status !== 'all') query.set('is_active', String(params.status === 'active'))
    return apiClient.get<TeamDirectoryResult>(`/employees/directory?${query}`, { signal })
  },
}
