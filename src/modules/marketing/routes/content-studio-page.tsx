import { useEffect, useState, type ReactNode } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate, useSearch } from '@tanstack/react-router'
import { Archive, CalendarDays, FileText, Plus, Sparkles, ThumbsUp, Eye } from 'lucide-react'

import { authSessionQueryOptions, hasPermission } from '@/shared/auth/session'
import { presentError } from '@/shared/errors'
import { Alert } from '@/shared/ui/alert'
import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'
import { CreationFlowActions, CreationFlowStepper } from '@/shared/ui/creation-flow'
import { DatePickerField } from '@/shared/ui/date-picker-field'
import { Dialog } from '@/shared/ui/dialog'
import { DropdownSelect } from '@/shared/ui/dropdown-select'
import { EmptyState, ErrorState, SectionErrorState, Skeleton } from '@/shared/ui/feedback-states'
import { FormControl, TextArea, TextInput } from '@/shared/ui/form-control'
import { FormSection } from '@/shared/ui/form-section'
import { ResponsivePageActionLabel } from '@/shared/ui/page-header'
import { PageLayout } from '@/shared/ui/page-layout'
import { StatusChip, type StatusTone } from '@/shared/ui/status-chip'
import { TimePickerField } from '@/shared/ui/time-picker-field'

import type { ContentDto } from '../features/content/content.api'
import { marketingContentApi } from '../features/content/content.api'
import { MarketingImagePicker } from '../components/marketing-image-picker'
import {
  localDateFromIso,
  localDateTimeToIso,
  localTimeFromIso,
} from '../features/content/content-date-time'
import {
  marketingContentQueryKeys,
  marketingContentQueries,
} from '../features/content/content.queries'
import type { MarketingContentSearch } from '../features/content/content.search'

const contentTypes = [
  { value: 'blog_post', label: 'Blog post' },
  { value: 'social_media', label: 'Social media' },
  { value: 'video', label: 'Video' },
  { value: 'infographic', label: 'Infographic' },
  { value: 'newsletter', label: 'Newsletter' },
  { value: 'article', label: 'Article' },
]
const platforms = [
  'linkedin',
  'facebook',
  'twitter',
  'instagram',
  'website',
  'medium',
  'youtube',
].map((value) => ({ value, label: value[0].toUpperCase() + value.slice(1) }))
const statuses = [
  { value: 'draft', label: 'Draft' },
  { value: 'scheduled', label: 'Scheduled' },
  { value: 'published', label: 'Published' },
  { value: 'archived', label: 'Archived' },
]

const contentEditorSteps = [
  {
    id: 'details',
    label: 'Content details',
    compactLabel: 'Details',
    detail: 'Set the title, format, channel, and editorial metadata.',
  },
  {
    id: 'copy',
    label: 'Copy & artwork',
    compactLabel: 'Copy',
    detail: 'Write the content and choose its featured artwork.',
  },
  {
    id: 'publishing',
    label: 'Publishing',
    compactLabel: 'Publish',
    detail: 'Set the schedule and any recorded publication details.',
  },
] as const

const emptyContentDraft = {
  title: '',
  contentType: 'social_media',
  platform: 'instagram',
  status: 'draft',
  body: '',
  excerpt: '',
  featuredImage: '',
  category: '',
  tags: '',
  keywords: '',
  externalUrl: '',
  metaDescription: '',
  scheduledDate: '',
  scheduledTime: '09:00',
  publishedDate: '',
  publishedTime: '09:00',
  isFeatured: false,
}

function scopeKey(permissions: Record<string, string[]>, employeeId: string) {
  const signature = Object.entries(permissions)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, value]) => `${key}:${[...value].sort().join(',')}`)
    .join('|')
  return `${employeeId}:${signature}`
}

function toneFor(status: string): StatusTone {
  if (status === 'published') return 'success'
  if (status === 'scheduled') return 'info'
  if (status === 'archived') return 'neutral'
  return 'warning'
}

function nice(value: string) {
  return value.replaceAll('_', ' ').replace(/\b\w/g, (character) => character.toUpperCase())
}
function metric(value: number) {
  return new Intl.NumberFormat('en-NG', { maximumFractionDigits: 1 }).format(value)
}

export function MarketingContentStudioPage() {
  const search = useSearch({
    from: '/_protected/marketing/content-studio',
  }) as MarketingContentSearch
  const navigate = useNavigate({ from: '/marketing/content-studio' })
  const session = useQuery(authSessionQueryOptions())
  const client = useQueryClient()
  const userId = session.data?.user.id ?? 0
  const key = scopeKey(session.data?.permissions ?? {}, String(session.data?.employee.id ?? ''))
  const canCreate = hasPermission(session.data?.permissions ?? {}, 'content', 'create')
  const canUpdate = hasPermission(session.data?.permissions ?? {}, 'content', 'update')
  const params = {
    limit: 50,
    offset: 0,
    search: search.q || undefined,
    status: search.status === 'all' ? undefined : search.status,
    content_type: search.contentType === 'all' ? undefined : search.contentType,
  }
  const query = useQuery({
    ...marketingContentQueries.contents(userId, key, params),
    enabled: userId > 0,
  })
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editing, setEditing] = useState<ContentDto | null>(null)
  const [featuredImageFile, setFeaturedImageFile] = useState<File | null>(null)
  const [dialogStep, setDialogStep] = useState(0)
  const [dialogMaxStep, setDialogMaxStep] = useState(0)
  const [contentErrors, setContentErrors] = useState<
    Partial<Record<'title' | 'scheduledDate', string>>
  >({})
  const [draft, setDraft] = useState({ ...emptyContentDraft })
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'danger'; message: string } | null>(
    null,
  )

  function updateSearch(partial: Partial<MarketingContentSearch>) {
    void navigate({ search: (previous: MarketingContentSearch) => ({ ...previous, ...partial }) })
  }
  function openCreate() {
    setEditing(null)
    setFeaturedImageFile(null)
    setDialogStep(0)
    setDialogMaxStep(0)
    setContentErrors({})
    setDraft({ ...emptyContentDraft })
    setFeedback(null)
    saveMutation.reset()
    setDialogOpen(true)
  }
  function openEdit(item: ContentDto) {
    setEditing(item)
    setFeaturedImageFile(null)
    setDialogStep(0)
    setDialogMaxStep(0)
    setContentErrors({})
    setDraft({
      title: item.title,
      contentType: item.content_type,
      platform: item.platform,
      status: item.status,
      body: item.body,
      excerpt: item.excerpt,
      featuredImage: item.featured_image ?? '',
      category: item.category,
      tags: item.tags,
      keywords: item.keywords,
      externalUrl: item.external_url,
      metaDescription: item.meta_description,
      scheduledDate: localDateFromIso(item.scheduled_date),
      scheduledTime: localTimeFromIso(item.scheduled_date),
      publishedDate: localDateFromIso(item.published_date),
      publishedTime: localTimeFromIso(item.published_date),
      isFeatured: item.is_featured,
    })
    setFeedback(null)
    saveMutation.reset()
    setDialogOpen(true)
  }
  const invalidate = () =>
    Promise.all([
      client.invalidateQueries({
        queryKey: [...marketingContentQueryKeys.scoped(userId, key), 'contents'],
      }),
      client.invalidateQueries({
        queryKey: [...marketingContentQueryKeys.scoped(userId, key), 'calendar'],
      }),
    ])
  const saveMutation = useMutation({
    mutationFn: async () => {
      let featuredImage = draft.featuredImage.trim() || null
      if (featuredImageFile) {
        featuredImage = (await marketingContentApi.uploadFile(featuredImageFile)).url
        setDraft((value) => ({ ...value, featuredImage: featuredImage ?? '' }))
        setFeaturedImageFile(null)
      }
      const payload = {
        title: draft.title.trim(),
        content_type: draft.contentType,
        platform: draft.platform,
        status: draft.status,
        body: draft.body,
        excerpt: draft.excerpt,
        featured_image: featuredImage,
        author_id: editing?.author_id ?? userId,
        scheduled_date: localDateTimeToIso(draft.scheduledDate, draft.scheduledTime),
        published_date: localDateTimeToIso(draft.publishedDate, draft.publishedTime),
        category: draft.category,
        tags: draft.tags,
        keywords: draft.keywords,
        external_url: draft.externalUrl,
        meta_description: draft.metaDescription,
        is_featured: draft.isFeatured,
      }
      return editing
        ? marketingContentApi.updateContent(editing.id, payload)
        : marketingContentApi.createContent(payload)
    },
    onSuccess: async () => {
      setDialogOpen(false)
      setFeedback({ tone: 'success', message: editing ? 'Content updated.' : 'Content saved.' })
      setEditing(null)
      setDraft({ ...emptyContentDraft })
      setFeaturedImageFile(null)
      setDialogStep(0)
      setDialogMaxStep(0)
      setContentErrors({})
      await invalidate()
    },
  })

  function validateStudioStep(step: number) {
    const errors: Partial<Record<'title' | 'scheduledDate', string>> = {}
    if (step === 0 && !draft.title.trim()) errors.title = 'Enter a title for this content.'
    if (step === 2 && draft.status === 'scheduled' && !draft.scheduledDate) {
      errors.scheduledDate = 'Choose a scheduled date for scheduled content.'
    }
    setContentErrors((current) =>
      step === 0
        ? { ...current, title: errors.title }
        : step === 2
          ? { ...current, scheduledDate: errors.scheduledDate }
          : current,
    )
    return errors
  }

  function continueStudioStep() {
    const errors = validateStudioStep(dialogStep)
    if (Object.keys(errors).length) {
      const invalidId = errors.title ? 'content-title' : 'content-scheduled-date'
      document.getElementById(invalidId)?.focus()
      return
    }
    const nextStep = Math.min(dialogStep + 1, contentEditorSteps.length - 1)
    setDialogMaxStep((current) => Math.max(current, nextStep))
    setDialogStep(nextStep)
  }

  function saveContent() {
    const errors = {
      ...validateStudioStep(0),
      ...validateStudioStep(2),
    }
    if (Object.keys(errors).length) {
      const invalidStep = errors.title ? 0 : 2
      setDialogStep(invalidStep)
      if (invalidStep === dialogStep) {
        document.getElementById(errors.title ? 'content-title' : 'content-scheduled-date')?.focus()
      }
      return
    }
    saveMutation.mutate()
  }

  function closeEditor() {
    setDialogOpen(false)
    setEditing(null)
    setDraft({ ...emptyContentDraft })
    setFeaturedImageFile(null)
    setDialogStep(0)
    setDialogMaxStep(0)
    setContentErrors({})
    saveMutation.reset()
  }

  useEffect(() => {
    if (!dialogOpen) return
    const id =
      dialogStep === 0
        ? 'content-title'
        : dialogStep === 1
          ? 'content-body'
          : 'content-scheduled-date'
    document.getElementById(id)?.focus()
  }, [dialogOpen, dialogStep])
  const archiveMutation = useMutation({
    mutationFn: (item: ContentDto) =>
      marketingContentApi.updateContent(item.id, {
        status: item.status === 'archived' ? 'draft' : 'archived',
      }),
    onSuccess: async (_, item) => {
      setFeedback({
        tone: 'success',
        message: item.status === 'archived' ? 'Content restored to drafts.' : 'Content archived.',
      })
      await invalidate()
    },
  })
  const data = query.data
  const items = data?.items ?? []
  const summary = items.reduce(
    (total, item) => ({
      views: total.views + item.views,
      engagement: total.engagement + item.total_engagement,
    }),
    { views: 0, engagement: 0 },
  )

  return (
    <PageLayout
      title="Content Studio"
      subtitle="Manage editorial content and the performance figures recorded in Bomach OS."
      actionsInline
      leading={
        <span className="bg-nav-area-marketing-soft text-nav-area-marketing rounded-control flex size-10 items-center justify-center">
          <Sparkles className="size-5" aria-hidden="true" />
        </span>
      }
      actions={
        canCreate ? (
          <Button
            onClick={openCreate}
            size="sm"
            aria-label="Create content"
            className="max-[480px]:text-caption max-[480px]:min-h-9 max-[480px]:px-3 max-[361px]:size-9 max-[361px]:px-0"
            leadingIcon={<Plus className="size-4" aria-hidden="true" />}
          >
            <ResponsivePageActionLabel full="New content" compact="New" />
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
            description="Content was not updated."
            onRetry={() => archiveMutation.reset()}
          />
        ) : null}
        {query.isError && data ? (
          <SectionErrorState
            error={query.error}
            description="Saved content is still shown. Try again to refresh it."
            onRetry={() => void query.refetch()}
          />
        ) : null}
        <Card className="tablet:p-5 space-y-5 p-4" elevation="sm">
          <div className="flex min-w-0 flex-wrap items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <span className="bg-nav-area-marketing-soft text-nav-area-marketing rounded-control flex size-10 shrink-0 items-center justify-center">
                <FileText className="size-5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="text-overline text-nav-area-marketing font-semibold tracking-wide uppercase">
                  Content library
                </p>
                <h2 className="text-h3 text-text-primary mt-0.5 font-semibold">
                  Editorial records
                </h2>
              </div>
            </div>
            <span className="rounded-control bg-surface-muted text-body-sm text-text-secondary inline-flex min-h-9 items-center px-3 font-medium tabular-nums">
              {data?.count ?? '—'} records
            </span>
          </div>
          <div className="tablet:grid-cols-2 wide:grid-cols-3 grid min-w-0 grid-cols-1 gap-3">
            <FormControl id="content-search" label="Search content">
              <TextInput
                value={search.q}
                onChange={(event) => updateSearch({ q: event.target.value })}
                placeholder="Title, body, or tags"
              />
            </FormControl>
            <FormControl id="content-status" label="Status">
              <DropdownSelect
                value={search.status}
                options={[{ value: 'all', label: 'All statuses' }, ...statuses]}
                onChange={(status) =>
                  updateSearch({ status: status as MarketingContentSearch['status'] })
                }
              />
            </FormControl>
            <FormControl id="content-type" label="Content format">
              <DropdownSelect
                value={search.contentType}
                options={[{ value: 'all', label: 'All formats' }, ...contentTypes]}
                onChange={(contentType) => updateSearch({ contentType })}
                searchable
              />
            </FormControl>
          </div>
          <div className="border-border-subtle space-y-3 border-t pt-4">
            <div>
              <h3 className="text-label text-text-primary font-semibold">Recorded performance</h3>
              <p className="text-caption text-text-secondary mt-0.5">
                Figures stored for the content records currently shown.
              </p>
            </div>
            <div className="wide:grid-cols-4 grid grid-cols-2 gap-3">
              <Metric
                icon={<FileText className="size-4" />}
                label="Content items"
                value={data?.count ?? '—'}
              />
              <Metric
                icon={<Eye className="size-4" />}
                label="Views recorded"
                value={metric(summary.views)}
              />
              <Metric
                icon={<ThumbsUp className="size-4" />}
                label="Engagements"
                value={metric(summary.engagement)}
              />
              <Metric
                icon={<CalendarDays className="size-4" />}
                label="Scheduled"
                value={items.filter((item) => item.status === 'scheduled').length}
              />
            </div>
          </div>
        </Card>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-body-sm text-text-secondary">{data?.count ?? 0} content records</p>
          <Link
            to="/marketing/calendar"
            className="text-nav-area-marketing text-label inline-flex min-h-10 items-center font-semibold"
          >
            Open content calendar <CalendarDays className="ml-2 size-4" aria-hidden="true" />
          </Link>
        </div>
        {query.isLoading ? (
          <div className="tablet:grid-cols-2 wide:grid-cols-3 grid grid-cols-1 gap-4">
            {Array.from({ length: 6 }, (_, i) => (
              <Skeleton key={i} className="h-64" />
            ))}
          </div>
        ) : query.isError && !data ? (
          <ErrorState
            title="Content could not load"
            error={query.error}
            action={
              <Button variant="outline" onClick={() => void query.refetch()}>
                Try again
              </Button>
            }
          />
        ) : items.length === 0 ? (
          <Card>
            <EmptyState
              title="No content matches these filters"
              description="Create an editorial record to plan copy, metadata, and a supported publication date."
              action={canCreate ? <Button onClick={openCreate}>Create content</Button> : undefined}
            />
          </Card>
        ) : (
          <div className="tablet:grid-cols-2 wide:grid-cols-3 grid min-w-0 grid-cols-1 gap-4">
            {items.map((item) => (
              <Card key={item.id} className="min-w-0 p-4" elevation="sm">
                <div className="flex min-w-0 items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-overline text-nav-area-marketing font-semibold tracking-wide uppercase">
                      {nice(item.content_type)} · {nice(item.platform)}
                    </p>
                    <h2 className="text-h3 text-text-primary mt-1 font-semibold break-words">
                      {item.title}
                    </h2>
                  </div>
                  <StatusChip dense label={nice(item.status)} tone={toneFor(item.status)} />
                </div>
                {item.excerpt ? (
                  <p className="text-body-sm text-text-secondary mt-3 line-clamp-3">
                    {item.excerpt}
                  </p>
                ) : null}
                <div className="rounded-control bg-surface-muted mt-4 grid grid-cols-3 gap-2 p-3">
                  <MetricMini label="Views" value={item.views} />
                  <MetricMini label="Engagement" value={item.total_engagement} />
                  <MetricMini label="Rate" value={`${metric(item.engagement_rate)}%`} />
                </div>
                <div className="text-caption text-text-secondary mt-3 space-y-1">
                  {item.scheduled_date ? (
                    <p>
                      Scheduled{' '}
                      {new Intl.DateTimeFormat('en-NG', {
                        dateStyle: 'medium',
                        timeStyle: 'short',
                      }).format(new Date(item.scheduled_date))}
                    </p>
                  ) : null}
                  {item.published_date ? (
                    <p>
                      Published{' '}
                      {new Intl.DateTimeFormat('en-NG', { dateStyle: 'medium' }).format(
                        new Date(item.published_date),
                      )}
                    </p>
                  ) : null}
                  {item.category ? (
                    <p>
                      {item.category}
                      {item.tags ? ` · ${item.tags}` : ''}
                    </p>
                  ) : null}
                </div>
                <div className="border-border-subtle mt-4 flex flex-wrap justify-end gap-2 border-t pt-3">
                  {canUpdate ? (
                    <Button size="sm" variant="outline" onClick={() => openEdit(item)}>
                      Edit
                    </Button>
                  ) : null}
                  {canUpdate ? (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => archiveMutation.mutate(item)}
                      disabled={archiveMutation.isPending}
                      leadingIcon={<Archive className="size-4" aria-hidden="true" />}
                    >
                      {item.status === 'archived' ? 'Restore' : 'Archive'}
                    </Button>
                  ) : null}
                </div>
              </Card>
            ))}
          </div>
        )}
        <p className="text-caption text-text-secondary">
          Views and engagement values show what is stored in Bomach OS. Social platform metrics are
          not synchronized automatically.
        </p>
      </div>
      <Dialog
        open={dialogOpen}
        onOpenChange={(open) => {
          if (!saveMutation.isPending && !open) closeEditor()
        }}
        title={editing ? 'Edit content' : 'Create content'}
        description={`Step ${dialogStep + 1} of ${contentEditorSteps.length} · ${contentEditorSteps[dialogStep]?.label}.`}
        size="xl"
        fitContent
        closeOnBackdrop={false}
        dismissDisabled={saveMutation.isPending}
        footer={
          <CreationFlowActions>
            {dialogStep > 0 ? (
              <Button
                variant="outline"
                disabled={saveMutation.isPending}
                onClick={() => setDialogStep((step) => step - 1)}
              >
                Back
              </Button>
            ) : null}
            <Button variant="outline" disabled={saveMutation.isPending} onClick={closeEditor}>
              Cancel
            </Button>
            {dialogStep < contentEditorSteps.length - 1 ? (
              <Button disabled={saveMutation.isPending} onClick={continueStudioStep}>
                Continue
              </Button>
            ) : (
              <Button isLoading={saveMutation.isPending} onClick={saveContent}>
                {editing ? 'Save changes' : 'Save content'}
              </Button>
            )}
          </CreationFlowActions>
        }
      >
        <div className="space-y-4">
          {saveMutation.isError ? (
            <Alert tone="danger" role="alert">
              {presentError(saveMutation.error, 'form-submit').message} Your changes are still here.
            </Alert>
          ) : null}
          <CreationFlowStepper
            ariaLabel="Editorial content setup"
            steps={contentEditorSteps}
            currentStep={dialogStep}
            maxSelectableStep={dialogMaxStep}
            onStepSelect={(step) => {
              if (step > 0 && !draft.title.trim()) {
                setContentErrors((current) => ({
                  ...current,
                  title: 'Enter a title for this content.',
                }))
                setDialogStep(0)
                document.getElementById('content-title')?.focus()
                return
              }
              setDialogStep(step)
            }}
            variant="horizontal"
            hideDetailBelow480
          />
          {dialogStep === 0 ? (
            <FormSection className="space-y-4">
              <FormControl id="content-title" label="Title" required error={contentErrors.title}>
                <TextInput
                  value={draft.title}
                  onChange={(event) => {
                    setContentErrors((current) => ({ ...current, title: undefined }))
                    setDraft((value) => ({ ...value, title: event.target.value }))
                  }}
                  maxLength={500}
                />
              </FormControl>
              <div className="tablet:grid-cols-3 grid grid-cols-1 gap-3">
                <FormControl id="content-format" label="Format">
                  <DropdownSelect
                    value={draft.contentType}
                    options={contentTypes}
                    onChange={(contentType) => setDraft((value) => ({ ...value, contentType }))}
                    searchable
                  />
                </FormControl>
                <FormControl id="content-platform" label="Platform">
                  <DropdownSelect
                    value={draft.platform}
                    options={platforms}
                    onChange={(platform) => setDraft((value) => ({ ...value, platform }))}
                    searchable
                  />
                </FormControl>
                <FormControl id="content-status" label="Status">
                  <DropdownSelect
                    value={draft.status}
                    options={statuses}
                    onChange={(status) => {
                      setContentErrors((current) => ({ ...current, scheduledDate: undefined }))
                      setDraft((value) => ({ ...value, status }))
                    }}
                  />
                </FormControl>
              </div>
              <div className="tablet:grid-cols-2 grid grid-cols-1 gap-3">
                <FormControl id="content-category" label="Category">
                  <TextInput
                    value={draft.category}
                    onChange={(event) =>
                      setDraft((value) => ({ ...value, category: event.target.value }))
                    }
                  />
                </FormControl>
                <FormControl id="content-tags" label="Tags">
                  <TextInput
                    value={draft.tags}
                    onChange={(event) =>
                      setDraft((value) => ({ ...value, tags: event.target.value }))
                    }
                  />
                </FormControl>
                <FormControl id="content-keywords" label="Keywords">
                  <TextInput
                    value={draft.keywords}
                    onChange={(event) =>
                      setDraft((value) => ({ ...value, keywords: event.target.value }))
                    }
                  />
                </FormControl>
              </div>
              <label className="text-body-sm text-text-primary flex items-center gap-2">
                <input
                  className="accent-primary size-4"
                  type="checkbox"
                  checked={draft.isFeatured}
                  onChange={(event) =>
                    setDraft((value) => ({ ...value, isFeatured: event.target.checked }))
                  }
                />
                Feature this content
              </label>
            </FormSection>
          ) : dialogStep === 1 ? (
            <FormSection className="space-y-4">
              <FormControl id="content-body" label="Body">
                <TextArea
                  rows={10}
                  value={draft.body}
                  onChange={(event) =>
                    setDraft((value) => ({ ...value, body: event.target.value }))
                  }
                />
              </FormControl>
              <FormControl id="content-excerpt" label="Excerpt">
                <TextArea
                  rows={3}
                  value={draft.excerpt}
                  onChange={(event) =>
                    setDraft((value) => ({ ...value, excerpt: event.target.value }))
                  }
                  maxLength={500}
                />
              </FormControl>
              <FormControl
                id="content-image-picker"
                label="Featured image"
                description="Choose an image from this device. The image is uploaded when the content is saved."
              >
                <MarketingImagePicker
                  id="content-featured-image"
                  label="Choose a featured image"
                  currentUrl={draft.featuredImage}
                  file={featuredImageFile}
                  onChange={setFeaturedImageFile}
                  onClear={() => setDraft((value) => ({ ...value, featuredImage: '' }))}
                  disabled={saveMutation.isPending}
                />
              </FormControl>
            </FormSection>
          ) : (
            <FormSection className="space-y-4">
              <div className="tablet:grid-cols-2 grid grid-cols-1 gap-3">
                <FormControl
                  id="content-scheduled-date"
                  label="Scheduled date"
                  error={contentErrors.scheduledDate}
                >
                  <DatePickerField
                    value={draft.scheduledDate}
                    onValueChange={(scheduledDate) => {
                      setContentErrors((current) => ({ ...current, scheduledDate: undefined }))
                      setDraft((value) => ({ ...value, scheduledDate }))
                    }}
                    clearable
                  />
                </FormControl>
                <FormControl id="content-scheduled-time" label="Scheduled time">
                  <TimePickerField
                    value={draft.scheduledTime}
                    onValueChange={(scheduledTime) =>
                      setDraft((value) => ({ ...value, scheduledTime }))
                    }
                  />
                </FormControl>
                <FormControl id="content-published-date" label="Published date">
                  <DatePickerField
                    value={draft.publishedDate}
                    onValueChange={(publishedDate) =>
                      setDraft((value) => ({ ...value, publishedDate }))
                    }
                    clearable
                  />
                </FormControl>
                <FormControl id="content-published-time" label="Published time">
                  <TimePickerField
                    value={draft.publishedTime}
                    onValueChange={(publishedTime) =>
                      setDraft((value) => ({ ...value, publishedTime }))
                    }
                  />
                </FormControl>
              </div>
              <FormControl id="content-external-url" label="External URL">
                <TextInput
                  type="url"
                  value={draft.externalUrl}
                  onChange={(event) =>
                    setDraft((value) => ({ ...value, externalUrl: event.target.value }))
                  }
                />
              </FormControl>
              <FormControl id="content-meta" label="Meta description">
                <TextArea
                  rows={2}
                  maxLength={160}
                  value={draft.metaDescription}
                  onChange={(event) =>
                    setDraft((value) => ({ ...value, metaDescription: event.target.value }))
                  }
                />
              </FormControl>
            </FormSection>
          )}
        </div>
      </Dialog>
    </PageLayout>
  )
}

function Metric({
  icon,
  label,
  value,
}: {
  icon: ReactNode
  label: string
  value: number | string
}) {
  return (
    <div className="rounded-control border-border-subtle bg-surface-muted flex min-w-0 items-start gap-3 border p-3">
      <span className="bg-surface text-nav-area-marketing rounded-control shadow-elevation-sm flex size-9 shrink-0 items-center justify-center">
        {icon}
      </span>
      <div className="min-w-0">
        <p className="text-caption text-text-secondary leading-snug">{label}</p>
        <p className="text-h3 text-text-primary mt-1 font-semibold tabular-nums">{value}</p>
      </div>
    </div>
  )
}
function MetricMini({ label, value }: { label: string; value: number | string }) {
  return (
    <div className="min-w-0">
      <p className="text-caption text-text-secondary">{label}</p>
      <p className="text-label text-text-primary mt-1 font-semibold tabular-nums">{value}</p>
    </div>
  )
}
