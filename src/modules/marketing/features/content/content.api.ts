import { apiClient } from '@/shared/api/api-client'

export interface ContentCalendarItemDto {
  id: number | null
  source: 'calendar_item' | 'content' | string
  title: string
  format: string
  platform: string
  division: string
  branch_id: number | null
  branch_name: string
  owner_id: number | null
  owner_name: string
  status: string
  effective_status: string
  due_date: string | null
  scheduled_at: string | null
  published_at: string | null
  calendar_date: string | null
  campaign_id: number | null
  campaign_name: string
  campaign_asset_id: number | null
  content_id: number | null
  funnel_stage: string
  description: string
  call_to_action: string
  specifications: string
  approval_notes: string
  sort_order: number
  created_at: string
  updated_at: string
}

export interface CalendarMetadataDto {
  statuses: Array<{ value: string; label: string }>
  formats: Array<{ value: string; label: string }>
  platforms: Array<{ value: string; label: string }>
  divisions: Array<{ value: string; label: string }>
  funnel_stages: Array<{ value: string; label: string }>
}

export interface ContentCalendarDto {
  period: { start: string; end: string }
  label: string
  filters: Record<string, unknown>
  kpis: {
    total: number
    published: number
    scheduled: number
    in_progress: number
    overdue: number
    published_label: string
  }
  days: Array<{ date: string; weekday: string; is_today: boolean; items: ContentCalendarItemDto[] }>
  rows: ContentCalendarItemDto[]
  metadata: CalendarMetadataDto
}

export interface CalendarBriefInput {
  title: string
  format: string
  platform: string
  division?: string
  branch_id?: number | null
  owner_name?: string
  status: string
  due_date?: string | null
  scheduled_at?: string | null
  campaign_id?: number | null
  funnel_stage?: string
  description?: string
  call_to_action?: string
  specifications?: string
  approval_notes?: string
}

export interface ContentDto {
  id: number
  title: string
  content_type: string
  status: string
  platform: string
  body: string
  excerpt: string
  featured_image: string | null
  views: number
  likes: number
  shares: number
  comments: number
  author_id: number | null
  published_date: string | null
  scheduled_date: string | null
  slug: string
  external_url: string
  meta_description: string
  keywords: string
  tags: string
  category: string
  is_featured: boolean
  allow_comments: boolean
  engagement_rate: number
  total_engagement: number
  is_published: boolean
  created_at: string
  updated_at: string
}

export interface MediaAssetDto {
  id: number
  title: string
  asset_type: string
  file_url: string
  thumbnail_url: string
  mime_type: string
  file_size_bytes: number
  display_size: string
  division: string
  branch_id: number | null
  branch_name: string
  owner_id: number | null
  owner_name: string
  campaign_id: number | null
  campaign_name: string
  campaign_asset_id: number | null
  campaign_asset_name: string
  calendar_item_id: number | null
  calendar_item_title: string
  content_id: number | null
  content_title: string
  tags: string
  description: string
  status: 'active' | 'archived' | string
  icon: string
  color: string
  uploaded_by_id: number | null
  uploaded_by_name: string
  created_at: string
  updated_at: string
  links?: Record<string, unknown>
}

export interface MediaLibraryDto {
  filters: Record<string, unknown>
  summary: {
    total_assets: number
    active_assets: number
    archived_assets: number
    total_size_bytes: number
    total_size_display: string
    type_counts: Array<{ asset_type: string; label: string; count: number }>
  }
  assets: MediaAssetDto[]
  metadata: {
    asset_types: Array<{ value: string; label: string }>
    statuses: Array<{ value: string; label: string }>
    divisions: Array<{ value: string; label: string }>
  }
  data_notes: string[]
}

export interface EmailAudienceDto {
  audiences: Array<{ key: string; label: string; count: number }>
  filters: { branch_id: number | null }
  data_notes: string[]
}

export interface EmailRecipientDto {
  email: string
  name: string
  source_group: string
  source_object_type: string
  source_object_id: number | null
}

export interface EmailPreviewDto {
  count: number
  skipped_count: number
  audience_groups: string[]
  filters: Record<string, unknown>
  recipients: EmailRecipientDto[]
}

export interface EmailCampaignDto {
  id: number
  subject: string
  body: string
  audience_groups: string[]
  filters: Record<string, unknown>
  status: string
  recipient_count: number
  sent_count: number
  failed_count: number
  created_by_id: number | null
  created_by_name: string
  sent_at: string | null
  created_at: string
  updated_at: string
  recipients?: Array<EmailRecipientDto & { status: string; error: string }>
}

function queryString(params: Record<string, string | number | boolean | null | undefined>): string {
  const query = new URLSearchParams()
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') query.set(key, String(value))
  })
  const encoded = query.toString()
  return encoded ? `?${encoded}` : ''
}

export const marketingContentApi = {
  calendar: (params: Record<string, string | number | undefined>, signal?: AbortSignal) =>
    apiClient.get<ContentCalendarDto>(`/content/calendar${queryString(params)}`, { signal }),
  createBrief: (payload: CalendarBriefInput) =>
    apiClient.post<ContentCalendarItemDto>('/content/calendar/briefs', payload),
  updateBrief: (itemId: number, payload: Partial<CalendarBriefInput>) =>
    apiClient.patch<ContentCalendarItemDto>(`/content/calendar/briefs/${itemId}`, payload),
  publishBrief: (itemId: number, payload: Record<string, unknown>) =>
    apiClient.post<{ calendar_item: ContentCalendarItemDto; content_id: number }>(
      `/content/calendar/briefs/${itemId}/publish`,
      payload,
    ),
  media: (params: Record<string, string | number | undefined>, signal?: AbortSignal) =>
    apiClient.get<MediaLibraryDto>(`/content/media-library${queryString(params)}`, { signal }),
  uploadFile: async (file: File) => {
    const form = new FormData()
    form.append('file', file)
    return apiClient.post<{ url: string }>('/others/upload-file', form)
  },
  createMediaAsset: (payload: Record<string, unknown>) =>
    apiClient.post<MediaAssetDto>('/content/media-library/assets', payload),
  updateMediaAsset: (assetId: number, payload: Record<string, unknown>) =>
    apiClient.patch<MediaAssetDto>(`/content/media-library/assets/${assetId}`, payload),
  contents: (params: Record<string, string | number | boolean | undefined>, signal?: AbortSignal) =>
    apiClient.get<{ count: number; items: ContentDto[] }>(`/content${queryString(params)}`, {
      signal,
    }),
  createContent: (payload: Record<string, unknown>) =>
    apiClient.post<ContentDto>('/content', payload),
  updateContent: (id: number, payload: Record<string, unknown>) =>
    apiClient.put<ContentDto>(`/content/${id}`, payload),
  deleteContent: (id: number) => apiClient.delete<{ detail: string }>(`/content/${id}`),
  emailAudiences: (branchId?: number, signal?: AbortSignal) =>
    apiClient.get<EmailAudienceDto>(
      `/marketing/email/audiences${queryString({ branch_id: branchId })}`,
      { signal },
    ),
  previewEmail: (payload: {
    audience_groups: string[]
    manual_recipients?: Array<{ email: string; name?: string }>
  }) => apiClient.post<EmailPreviewDto>('/marketing/email/preview', payload),
  sendEmail: (payload: {
    audience_groups: string[]
    subject: string
    body: string
    manual_recipients?: Array<{ email: string; name?: string }>
  }) =>
    apiClient.post<{ campaign: EmailCampaignDto; skipped_count: number }>(
      '/marketing/email/send',
      payload,
    ),
  emailCampaigns: (params: Record<string, string | number | undefined>, signal?: AbortSignal) =>
    apiClient.get<{ count: number; campaigns: EmailCampaignDto[] }>(
      `/marketing/email/campaigns${queryString(params)}`,
      { signal },
    ),
  emailCampaign: (campaignId: number, signal?: AbortSignal) =>
    apiClient.get<EmailCampaignDto>(`/marketing/email/campaigns/${campaignId}`, { signal }),
}
