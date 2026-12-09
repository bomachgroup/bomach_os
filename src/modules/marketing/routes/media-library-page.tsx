import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate, useSearch } from '@tanstack/react-router'
import {
  Archive,
  FileAudio2,
  FileImage,
  FileText,
  Film,
  Link2,
  Plus,
  UploadCloud,
} from 'lucide-react'

import { authSessionQueryOptions, hasPermission } from '@/shared/auth/session'
import { presentError } from '@/shared/errors'
import { Alert } from '@/shared/ui/alert'
import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'
import { Dialog } from '@/shared/ui/dialog'
import { DropdownSelect } from '@/shared/ui/dropdown-select'
import { EmptyState, ErrorState, SectionErrorState, Skeleton } from '@/shared/ui/feedback-states'
import { FormControl, TextArea, TextInput } from '@/shared/ui/form-control'
import { FormSection } from '@/shared/ui/form-section'
import { ResponsivePageActionLabel } from '@/shared/ui/page-header'
import { PageLayout } from '@/shared/ui/page-layout'
import { StatusChip } from '@/shared/ui/status-chip'

import type { MediaAssetDto } from '../features/content/content.api'
import { marketingContentApi } from '../features/content/content.api'
import {
  marketingContentQueryKeys,
  marketingContentQueries,
} from '../features/content/content.queries'
import type { MarketingMediaSearch } from '../features/content/content.search'
import { MarketingFilePicker } from '../components/marketing-image-picker'

const MAX_UPLOAD_BYTES = 15 * 1024 * 1024
const ACCEPTED_MEDIA_EXTENSIONS = new Set([
  'jpg',
  'jpeg',
  'png',
  'webp',
  'gif',
  'mp4',
  'mov',
  'm4v',
  'webm',
  'mp3',
  'wav',
  'ogg',
  'm4a',
  'pdf',
  'doc',
  'docx',
  'ppt',
  'pptx',
  'csv',
  'txt',
])

function isSupportedMediaFile(file: File) {
  const extension = file.name.split('.').pop()?.toLowerCase() ?? ''
  return ACCEPTED_MEDIA_EXTENSIONS.has(extension)
}

function scopeKey(permissions: Record<string, string[]>, employeeId: string) {
  const signature = Object.entries(permissions)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, value]) => `${key}:${[...value].sort().join(',')}`)
    .join('|')
  return `${employeeId}:${signature}`
}

function assetIcon(type: string) {
  if (type === 'image') return <FileImage className="size-5" aria-hidden="true" />
  if (type === 'video') return <Film className="size-5" aria-hidden="true" />
  if (type === 'audio') return <FileAudio2 className="size-5" aria-hidden="true" />
  if (type === 'document' || type === 'design_source')
    return <FileText className="size-5" aria-hidden="true" />
  return <UploadCloud className="size-5" aria-hidden="true" />
}

function inferType(file: File): string {
  if (file.type.startsWith('image/')) return 'image'
  if (file.type.startsWith('video/')) return 'video'
  if (file.type.startsWith('audio/')) return 'audio'
  if (file.type === 'application/pdf' || file.type.startsWith('text/')) return 'document'
  return 'other'
}

function formatBytes(value: number) {
  if (!value) return 'Size not recorded'
  const units = ['B', 'KB', 'MB', 'GB']
  let size = value
  let unit = 0
  while (size >= 1024 && unit < units.length - 1) {
    size /= 1024
    unit += 1
  }
  return `${new Intl.NumberFormat('en-NG', { maximumFractionDigits: 1 }).format(size)} ${units[unit]}`
}

function mediaKind(asset: MediaAssetDto): 'image' | 'video' | 'document' | 'audio' {
  if (asset.asset_type === 'image') return 'image'
  if (asset.asset_type === 'video') return 'video'
  if (asset.asset_type === 'audio') return 'audio'
  return 'document'
}

export function MarketingMediaLibraryPage() {
  const search = useSearch({ from: '/_protected/marketing/media' }) as MarketingMediaSearch
  const navigate = useNavigate({ from: '/marketing/media' })
  const session = useQuery(authSessionQueryOptions())
  const client = useQueryClient()
  const userId = session.data?.user.id ?? 0
  const key = scopeKey(session.data?.permissions ?? {}, String(session.data?.employee.id ?? ''))
  const canCreate = hasPermission(session.data?.permissions ?? {}, 'content', 'create')
  const canUpdate = hasPermission(session.data?.permissions ?? {}, 'content', 'update')
  const params = {
    asset_type: search.type === 'all' ? undefined : search.type,
    status: search.status === 'all' ? undefined : search.status,
    search: search.q || undefined,
    limit: 48,
  }
  const query = useQuery({
    ...marketingContentQueries.media(userId, key, params),
    enabled: userId > 0,
  })
  const [dialogOpen, setDialogOpen] = useState(false)
  const [selectedAsset, setSelectedAsset] = useState<MediaAssetDto | null>(null)
  const [file, setFile] = useState<File | null>(null)
  const [assetType, setAssetType] = useState('image')
  const [title, setTitle] = useState('')
  const [url, setUrl] = useState('')
  const [uploadedUrl, setUploadedUrl] = useState('')
  const [division, setDivision] = useState('')
  const [tags, setTags] = useState('')
  const [description, setDescription] = useState('')
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'danger'; message: string } | null>(
    null,
  )
  const [validationMessage, setValidationMessage] = useState('')

  function updateSearch(partial: Partial<MarketingMediaSearch>) {
    void navigate({ search: (previous: MarketingMediaSearch) => ({ ...previous, ...partial }) })
  }

  function openCreate() {
    setSelectedAsset(null)
    setFile(null)
    setAssetType('image')
    setTitle('')
    setUrl('')
    setUploadedUrl('')
    setDivision('')
    setTags('')
    setDescription('')
    setValidationMessage('')
    setFeedback(null)
    setDialogOpen(true)
  }

  function openEdit(asset: MediaAssetDto) {
    setSelectedAsset(asset)
    setFile(null)
    setAssetType(asset.asset_type)
    setTitle(asset.title)
    setUrl(asset.file_url)
    setUploadedUrl('')
    setDivision(asset.division)
    setTags(asset.tags)
    setDescription(asset.description)
    setValidationMessage('')
    setFeedback(null)
    setDialogOpen(true)
  }

  const invalidate = () =>
    client.invalidateQueries({
      queryKey: [...marketingContentQueryKeys.scoped(userId, key), 'media'],
    })
  const saveMutation = useMutation({
    mutationFn: async () => {
      if (file && file.size > MAX_UPLOAD_BYTES) throw new Error('Choose a file smaller than 15 MB.')
      let fileUrl = (uploadedUrl || url).trim()
      const fileSize = file?.size ?? selectedAsset?.file_size_bytes ?? 0
      const mimeType = file?.type ?? selectedAsset?.mime_type ?? ''
      if (file && !uploadedUrl) {
        const uploaded = await marketingContentApi.uploadFile(file)
        fileUrl = uploaded.url
        setUrl(uploaded.url)
        setUploadedUrl(uploaded.url)
        setFile(null)
      }
      if (!fileUrl)
        throw new Error('Choose a file from this device before adding it to the library.')
      const payload = {
        title: title.trim(),
        asset_type: assetType,
        file_url: fileUrl,
        thumbnail_url: assetType === 'image' ? fileUrl : '',
        mime_type: mimeType,
        file_size_bytes: fileSize,
        division,
        tags: tags.trim(),
        description: description.trim(),
        status: selectedAsset?.status ?? 'active',
      }
      return selectedAsset
        ? marketingContentApi.updateMediaAsset(selectedAsset.id, payload)
        : marketingContentApi.createMediaAsset(payload)
    },
    onSuccess: async () => {
      setDialogOpen(false)
      setFeedback({
        tone: 'success',
        message: selectedAsset ? 'Media details updated.' : 'Media added to the library.',
      })
      await invalidate()
    },
  })
  const archiveMutation = useMutation({
    mutationFn: (asset: MediaAssetDto) =>
      marketingContentApi.updateMediaAsset(asset.id, {
        status: asset.status === 'archived' ? 'active' : 'archived',
      }),
    onSuccess: async (_, asset) => {
      setFeedback({
        tone: 'success',
        message:
          asset.status === 'archived' ? 'Media restored to the active library.' : 'Media archived.',
      })
      await invalidate()
    },
  })
  const data = query.data
  const assets = data?.assets ?? []

  return (
    <PageLayout
      title="Media library"
      subtitle="Keep reusable campaign artwork and files organized in one place."
      actionsInline
      leading={
        <span className="bg-nav-area-marketing-soft text-nav-area-marketing rounded-control flex size-10 items-center justify-center">
          <FileImage className="size-5" aria-hidden="true" />
        </span>
      }
      actions={
        canCreate ? (
          <Button
            onClick={openCreate}
            size="sm"
            aria-label="Add media"
            className="max-[480px]:text-caption max-[480px]:min-h-9 max-[480px]:px-3 max-[361px]:size-9 max-[361px]:px-0"
            leadingIcon={<Plus className="size-4" aria-hidden="true" />}
          >
            <ResponsivePageActionLabel full="Add media" compact="Add" />
          </Button>
        ) : undefined
      }
    >
      <div className="space-y-5">
        {feedback ? (
          <Alert tone={feedback.tone} role={feedback.tone === 'danger' ? 'alert' : 'status'}>
            {feedback.message}
          </Alert>
        ) : null}
        {archiveMutation.isError ? (
          <SectionErrorState
            error={archiveMutation.error}
            description="The media status was not changed."
            onRetry={() => archiveMutation.reset()}
          />
        ) : null}
        <Card className="tablet:p-5 space-y-4 p-4" elevation="sm">
          <div className="tablet:grid-cols-3 grid min-w-0 grid-cols-1 gap-3">
            <FormControl id="media-search" label="Search media">
              <TextInput
                value={search.q}
                onChange={(event) => updateSearch({ q: event.target.value })}
                placeholder="Title, tags, campaign"
              />
            </FormControl>
            <FormControl id="media-type" label="Asset type">
              <DropdownSelect
                value={search.type}
                options={[
                  { value: 'all', label: 'All types' },
                  ...(data?.metadata.asset_types ?? []),
                ]}
                onChange={(type) => updateSearch({ type: type as MarketingMediaSearch['type'] })}
                searchable
              />
            </FormControl>
            <FormControl id="media-status" label="Status">
              <DropdownSelect
                value={search.status}
                options={[
                  { value: 'all', label: 'All statuses' },
                  ...(data?.metadata.statuses ?? []),
                ]}
                onChange={(status) =>
                  updateSearch({ status: status as MarketingMediaSearch['status'] })
                }
              />
            </FormControl>
          </div>
          <div className="flex flex-wrap gap-2">
            <StatusChip label={`${data?.summary.total_assets ?? '—'} total`} tone="info" />
            <StatusChip label={`${data?.summary.active_assets ?? '—'} active`} tone="success" />
            <StatusChip label={`${data?.summary.archived_assets ?? '—'} archived`} tone="neutral" />
          </div>
        </Card>
        {query.isLoading ? (
          <div className="tablet:grid-cols-2 wide:grid-cols-3 grid grid-cols-1 gap-4">
            {Array.from({ length: 6 }, (_, i) => (
              <Skeleton key={i} className="h-64" />
            ))}
          </div>
        ) : query.isError ? (
          <ErrorState
            title="Media library could not load"
            error={query.error}
            action={
              <Button variant="outline" onClick={() => void query.refetch()}>
                Try again
              </Button>
            }
          />
        ) : assets.length === 0 ? (
          <Card>
            <EmptyState
              title="No media matches these filters"
              description="Add artwork or files here so they can be reused in campaign pages and content briefs."
              action={canCreate ? <Button onClick={openCreate}>Add media</Button> : undefined}
            />
          </Card>
        ) : (
          <div className="tablet:grid-cols-2 wide:grid-cols-3 grid min-w-0 grid-cols-1 gap-4">
            {assets.map((asset) => (
              <Card key={asset.id} className="min-w-0 overflow-hidden" elevation="sm">
                <button
                  type="button"
                  onClick={() => openEdit(asset)}
                  className="group focus-visible:shadow-focus-ring w-full text-left"
                >
                  <div className="bg-surface-muted flex aspect-[16/9] min-w-0 items-center justify-center overflow-hidden">
                    {mediaKind(asset) === 'image' ? (
                      <img
                        src={asset.thumbnail_url || asset.file_url}
                        alt=""
                        loading="lazy"
                        className="size-full object-cover transition-transform group-hover:scale-[1.02]"
                      />
                    ) : (
                      <span className="bg-surface text-nav-area-marketing rounded-surface flex size-14 items-center justify-center">
                        {assetIcon(asset.asset_type)}
                      </span>
                    )}
                  </div>
                  <div className="space-y-2 p-4">
                    <div className="flex items-start justify-between gap-3">
                      <h2 className="text-label text-text-primary min-w-0 font-semibold break-words">
                        {asset.title}
                      </h2>
                      <StatusChip
                        dense
                        label={asset.status === 'archived' ? 'Archived' : 'Active'}
                        tone={asset.status === 'archived' ? 'neutral' : 'success'}
                      />
                    </div>
                    <p className="text-caption text-text-secondary">
                      {asset.asset_type.replaceAll('_', ' ')} ·{' '}
                      {asset.display_size || formatBytes(asset.file_size_bytes)}
                    </p>
                    {asset.description ? (
                      <p className="text-body-sm text-text-secondary line-clamp-2">
                        {asset.description}
                      </p>
                    ) : null}
                    {asset.tags ? (
                      <p className="text-caption text-text-secondary truncate">{asset.tags}</p>
                    ) : null}
                    {asset.campaign_name || asset.calendar_item_title || asset.content_title ? (
                      <p className="text-caption text-nav-area-marketing flex items-center gap-1.5">
                        <Link2 className="size-3.5 shrink-0" aria-hidden="true" />
                        <span className="truncate">
                          {asset.campaign_name || asset.calendar_item_title || asset.content_title}
                        </span>
                      </p>
                    ) : null}
                  </div>
                </button>
                {canUpdate ? (
                  <div className="border-border-subtle flex justify-end border-t px-4 py-2">
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => archiveMutation.mutate(asset)}
                      disabled={archiveMutation.isPending}
                      leadingIcon={<Archive className="size-4" aria-hidden="true" />}
                    >
                      {asset.status === 'archived' ? 'Restore' : 'Archive'}
                    </Button>
                  </div>
                ) : null}
              </Card>
            ))}
          </div>
        )}
      </div>
      <Dialog
        open={dialogOpen}
        onOpenChange={(open) => {
          if (!saveMutation.isPending) setDialogOpen(open)
        }}
        title={selectedAsset ? 'Edit media details' : 'Add media'}
        description="Choose a file from your device and add details so the team can find and reuse it."
        size="lg"
        fitContent
        compactOnMobile
        dismissDisabled={saveMutation.isPending}
        footer={
          <div className="flex justify-end gap-2">
            <Button
              variant="outline"
              disabled={saveMutation.isPending}
              onClick={() => setDialogOpen(false)}
            >
              Cancel
            </Button>
            <Button
              isLoading={saveMutation.isPending}
              disabled={!title.trim() || (!selectedAsset && !file && !uploadedUrl)}
              onClick={() => {
                setValidationMessage('')
                saveMutation.mutate()
              }}
            >
              {selectedAsset ? 'Save details' : 'Add to library'}
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          {validationMessage || saveMutation.isError ? (
            <Alert tone="danger" role="alert" title="Media could not be saved">
              {validationMessage ||
                (saveMutation.error
                  ? presentError(saveMutation.error, 'form-submit').message
                  : undefined) ||
                'The media asset could not be saved.'}
              {saveMutation.isError ? ' Your details are still here.' : null}
            </Alert>
          ) : null}
          <FormSection className="space-y-4">
            <FormControl
              id="media-file-picker"
              label="Upload file"
              description="Images, video, audio, and common documents up to 15 MB."
            >
              <MarketingFilePicker
                id="media-file-picker"
                label="Choose a media file"
                accept=".jpg,.jpeg,.png,.webp,.gif,.mp4,.mov,.m4v,.webm,.mp3,.wav,.ogg,.m4a,.pdf,.doc,.docx,.ppt,.pptx,.csv,.txt"
                currentUrl={url}
                currentLabel={
                  selectedAsset
                    ? selectedAsset.asset_type.replaceAll('_', ' ') +
                      ' · ' +
                      (selectedAsset.display_size || formatBytes(selectedAsset.file_size_bytes))
                    : ''
                }
                file={file}
                onChange={(chosen) => {
                  setUploadedUrl('')
                  if (chosen) {
                    if (!isSupportedMediaFile(chosen)) {
                      setFile(null)
                      setUrl(selectedAsset?.file_url ?? '')
                      setValidationMessage(
                        'Choose a supported image, video, audio, or document file.',
                      )
                      return
                    }
                    setTitle((current) => current || chosen.name.replace(/\.[^.]+$/, ''))
                    setAssetType(inferType(chosen))
                    setValidationMessage(
                      chosen.size > MAX_UPLOAD_BYTES
                        ? 'This file is larger than the 15 MB upload limit.'
                        : '',
                    )
                  }
                  setFile(chosen)
                }}
                onClear={() => {
                  setUploadedUrl('')
                  setUrl(selectedAsset?.file_url ?? '')
                }}
                disabled={saveMutation.isPending}
              />
            </FormControl>
            <FormControl id="media-title" label="Title" required>
              <TextInput
                value={title}
                maxLength={255}
                onChange={(event) => setTitle(event.target.value)}
              />
            </FormControl>
            <div className="tablet:grid-cols-2 grid grid-cols-1 gap-3">
              <FormControl id="media-asset-type" label="Asset type">
                <DropdownSelect
                  value={assetType}
                  options={
                    data?.metadata.asset_types ?? [
                      { value: 'image', label: 'Image' },
                      { value: 'video', label: 'Video' },
                      { value: 'document', label: 'Document' },
                      { value: 'audio', label: 'Audio' },
                      { value: 'design_source', label: 'Design source' },
                      { value: 'other', label: 'Other' },
                    ]
                  }
                  onChange={setAssetType}
                />
              </FormControl>
              <FormControl id="media-division" label="Division">
                <DropdownSelect
                  value={division}
                  options={[
                    { value: '', label: 'No division' },
                    ...(data?.metadata.divisions ?? []),
                  ]}
                  onChange={setDivision}
                  searchable
                />
              </FormControl>
            </div>
            <p className="text-caption text-text-secondary">
              Images show a preview. Other files display their type and size.
            </p>
            <FormControl id="media-tags" label="Tags">
              <TextInput
                value={tags}
                onChange={(event) => setTags(event.target.value)}
                placeholder="e.g. fortress city, launch"
              />
            </FormControl>
            <FormControl id="media-description" label="Description">
              <TextArea
                rows={3}
                value={description}
                onChange={(event) => setDescription(event.target.value)}
              />
            </FormControl>
          </FormSection>
        </div>
      </Dialog>
    </PageLayout>
  )
}
