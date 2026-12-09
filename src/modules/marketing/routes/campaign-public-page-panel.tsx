import { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { ExternalLink, FileImage, History, Plus, Trash2 } from 'lucide-react'

import { ApiError } from '@/shared/api/api-error'
import { presentError } from '@/shared/errors'
import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'
import { Dialog } from '@/shared/ui/dialog'
import { DropdownSelect } from '@/shared/ui/dropdown-select'
import { Alert } from '@/shared/ui/alert'
import { EmptyState, ErrorState, SectionErrorState, Skeleton } from '@/shared/ui/feedback-states'
import { FormControl, TextArea, TextInput } from '@/shared/ui/form-control'
import { FormSection } from '@/shared/ui/form-section'
import { StatusChip } from '@/shared/ui/status-chip'

import { marketingContentApi } from '../features/content/content.api'
import {
  marketingCampaignsApi,
  type CampaignLeadFormQuestionDto,
  type CampaignPublicPageDto,
  type CampaignSubmissionDto,
} from '../features/campaigns/campaigns.api'
import {
  marketingCampaignQueryKeys,
  marketingCampaignQueries,
} from '../features/campaigns/campaigns.queries'
import { MarketingImagePicker } from '../components/marketing-image-picker'

type PanelTab = 'page' | 'form' | 'routing' | 'submissions'

function errorMessage(error: unknown, fallback: string) {
  if (error instanceof ApiError) return presentError(error, 'form-submit').message
  if (error instanceof Error) return error.message
  return fallback
}

const pageDefaults = (name: string): Partial<CampaignPublicPageDto> => ({
  slug: name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, ''),
  eyebrow: '',
  headline: '',
  subheadline: '',
  description: '',
  location: '',
  plot_size_sqm: 500,
  standard_price: '',
  promotion_price: '',
  promotion_limit: 0,
  bonus_blocks: 0,
  bonus_text: '',
  hero_image_url: '',
  social_title: name,
  social_description: '',
  social_image_url: '',
  contact_phone: '',
  contact_whatsapp: '',
  proximity: [],
  features: [],
  lead_form_id: null,
  claims_verified: false,
  published: false,
})

const starterQuestions = [
  {
    key: 'preferred_contact_method',
    label: 'How should we contact you?',
    field_type: 'select',
    required: true,
    options: ['Call', 'WhatsApp', 'Email'],
    help_text: '',
    placeholder: '',
    sort_order: 0,
    is_active: true,
  },
  {
    key: 'purchase_timeline',
    label: 'When are you planning to make a decision?',
    field_type: 'select',
    required: true,
    options: ['Immediately', 'Within 1 month', 'Within 3 months', 'Still exploring'],
    help_text: '',
    placeholder: '',
    sort_order: 1,
    is_active: true,
  },
  {
    key: 'budget_fit',
    label: 'Would you like to discuss the available price and payment options?',
    field_type: 'select',
    required: true,
    options: ['Yes', 'I need more information', 'Not yet'],
    help_text: '',
    placeholder: '',
    sort_order: 2,
    is_active: true,
  },
  {
    key: 'contact_consent',
    label: 'I agree to be contacted about this enquiry.',
    field_type: 'checkbox',
    required: true,
    options: [],
    help_text: '',
    placeholder: '',
    sort_order: 3,
    is_active: true,
  },
]

function label(value: string) {
  return value.replaceAll('_', ' ').replace(/\b\w/g, (char) => char.toUpperCase())
}

function lines(value: string[] | undefined) {
  return (value ?? []).join('\n')
}

function fromLines(value: string) {
  return value
    .split('\n')
    .map((item) => item.trim())
    .filter(Boolean)
}

function formatNaira(value: string | number | null | undefined) {
  if (value === '' || value === null || value === undefined || !Number.isFinite(Number(value)))
    return 'Not recorded'
  return new Intl.NumberFormat('en-NG', {
    style: 'currency',
    currency: 'NGN',
    maximumFractionDigits: 0,
  }).format(Number(value))
}

function SummaryGroup({ title, rows }: { title: string; rows: Array<[string, string]> }) {
  return (
    <section className="rounded-control border-border-subtle min-w-0 border p-4">
      <h4 className="text-label text-text-primary font-semibold">{title}</h4>
      <dl className="tablet:grid-cols-2 mt-3 grid min-w-0 grid-cols-1 gap-3">
        {rows.map(([name, value]) => (
          <div key={name} className="min-w-0">
            <dt className="text-caption text-text-secondary">{name}</dt>
            <dd className="text-body-sm text-text-primary mt-1 break-words">
              {value || 'Not provided'}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  )
}

function ImageSummary({ title, url }: { title: string; url: string }) {
  return (
    <section className="rounded-control border-border-subtle bg-surface-muted flex min-w-0 items-center gap-3 border p-3">
      <div className="border-border-subtle bg-surface rounded-control flex size-16 shrink-0 items-center justify-center overflow-hidden border">
        {url ? (
          <img src={url} alt="" loading="lazy" className="size-full object-cover" />
        ) : (
          <FileImage className="text-text-muted size-6" aria-hidden="true" />
        )}
      </div>
      <div className="min-w-0">
        <p className="text-caption text-text-secondary">{title}</p>
        <p className="text-body-sm text-text-primary mt-1">
          {url ? 'Image attached' : 'No image selected'}
        </p>
        {url ? (
          <a
            href={url}
            target="_blank"
            rel="noreferrer"
            className="text-caption text-nav-area-marketing mt-1 inline-flex min-h-8 items-center gap-1 font-semibold"
          >
            View artwork <ExternalLink className="size-3.5" aria-hidden="true" />
          </a>
        ) : null}
      </div>
    </section>
  )
}

export function CampaignPublicPagePanel({
  campaignId,
  campaignName,
  canCreate,
  canUpdate,
  canDelete,
  userId,
  scopeKey,
}: {
  campaignId: number
  campaignName: string
  canCreate: boolean
  canUpdate: boolean
  canDelete: boolean
  userId: number
  scopeKey: string
}) {
  const client = useQueryClient()
  const [tab, setTab] = useState<PanelTab>('page')
  const [draft, setDraft] = useState<Partial<CampaignPublicPageDto>>(() =>
    pageDefaults(campaignName),
  )
  const [dirty, setDirty] = useState(false)
  const [pageEditorOpen, setPageEditorOpen] = useState(false)
  const [pageStep, setPageStep] = useState(0)
  const [pageEditorError, setPageEditorError] = useState('')
  const [isUploadingArtwork, setIsUploadingArtwork] = useState(false)
  const [heroFile, setHeroFile] = useState<File | null>(null)
  const [socialFile, setSocialFile] = useState<File | null>(null)
  const [selectedFormId, setSelectedFormId] = useState<string | null>(null)
  const [selectedSubmission, setSelectedSubmission] = useState<CampaignSubmissionDto | null>(null)
  const [formEditorOpen, setFormEditorOpen] = useState(false)
  const [formEditorKind, setFormEditorKind] = useState<'create' | 'edit'>('edit')
  const [formNameDraft, setFormNameDraft] = useState('')
  const [formStatusDraft, setFormStatusDraft] = useState('draft')
  const [questionDraft, setQuestionDraft] = useState<CampaignLeadFormQuestionDto[]>([])
  const [formEditorError, setFormEditorError] = useState('')
  const [searchText, setSearchText] = useState('')
  const [confirmAction, setConfirmAction] = useState<'publish' | 'delete' | null>(null)
  const [confirmError, setConfirmError] = useState('')
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'danger'; message: string } | null>(
    null,
  )

  const campaignQuery = useQuery({
    queryKey: [
      ...marketingCampaignQueryKeys.scoped(userId, scopeKey),
      'campaign-record',
      campaignId,
    ],
    queryFn: ({ signal }) => marketingCampaignsApi.getCampaign(campaignId, signal),
    staleTime: 60_000,
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
    retry: 1,
  })
  const pageQuery = useQuery<CampaignPublicPageDto | null>({
    queryKey: marketingCampaignQueryKeys.publicPage(userId, scopeKey, campaignId),
    staleTime: 60_000,
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
    retry: 1,
    queryFn: async ({ signal }) => {
      try {
        return await marketingCampaignsApi.publicPage(campaignId, signal)
      } catch (error) {
        if (
          typeof error === 'object' &&
          error !== null &&
          'status' in error &&
          error.status === 404
        )
          return null
        throw error
      }
    },
  })
  const formsQuery = useQuery(marketingCampaignQueries.leadForms(userId, scopeKey, campaignId))
  const forms = formsQuery.data ?? []
  const selectedForm =
    selectedFormId === null ? forms[0] : forms.find((form) => String(form.id) === selectedFormId)
  const routingQuery = useQuery({
    ...marketingCampaignQueries.routingOptions(userId, scopeKey),
    enabled: tab === 'routing' || tab === 'submissions',
  })
  const submissionsQuery = useQuery({
    ...marketingCampaignQueries.submissions(
      userId,
      scopeKey,
      campaignId,
      Number(selectedForm?.id ?? 0),
      {
        limit: 20,
        offset: 0,
        search: searchText.trim() || undefined,
      },
    ),
    enabled: tab === 'submissions' && Boolean(selectedForm?.id),
  })
  const historyQuery = useQuery({
    ...marketingCampaignQueries.assignmentHistory(
      userId,
      scopeKey,
      campaignId,
      Number(selectedSubmission?.form_id ?? selectedForm?.id ?? 0),
      Number(selectedSubmission?.id ?? 0),
    ),
    enabled: Boolean(selectedSubmission),
  })

  const currentPage = pageQuery.data
  const pageValue = useMemo(
    () => (dirty ? draft : (currentPage ?? pageDefaults(campaignName))),
    [campaignName, currentPage, dirty, draft],
  )
  const pageMutation = useMutation({
    mutationFn: async (payload: Partial<CampaignPublicPageDto>) =>
      currentPage
        ? marketingCampaignsApi.updatePublicPage(campaignId, payload)
        : marketingCampaignsApi.createPublicPage(campaignId, payload),
    onSuccess: async (value) => {
      setDraft(value)
      setDirty(false)
      setPageEditorOpen(false)
      setPageEditorError('')
      setHeroFile(null)
      setSocialFile(null)
      setConfirmAction(null)
      setConfirmError('')
      setFeedback({
        tone: 'success',
        message: value.published
          ? 'The public campaign page is published.'
          : 'The public campaign page was saved as a draft.',
      })
      await Promise.all([
        client.invalidateQueries({
          queryKey: marketingCampaignQueryKeys.publicPage(userId, scopeKey, campaignId),
        }),
        client.invalidateQueries({
          queryKey: marketingCampaignQueryKeys.workspace(userId, scopeKey, campaignId),
        }),
      ])
    },
    onError: (error) => {
      const message = errorMessage(error, 'The public page could not be saved.')
      if (confirmAction) setConfirmError(message)
      else setPageEditorError(message)
    },
  })
  const deletePageMutation = useMutation({
    mutationFn: () => marketingCampaignsApi.deletePublicPage(campaignId),
    onSuccess: async () => {
      setConfirmAction(null)
      setConfirmError('')
      setDirty(false)
      setDraft(pageDefaults(campaignName))
      setFeedback({
        tone: 'success',
        message: 'The public page was deleted. Campaign leads and forms remain available.',
      })
      await client.invalidateQueries({
        queryKey: marketingCampaignQueryKeys.publicPage(userId, scopeKey, campaignId),
      })
    },
    onError: (error) =>
      setConfirmError(errorMessage(error, 'The public page could not be deleted.')),
  })
  const formDetailsMutation = useMutation({
    mutationFn: async () => {
      const name = formNameDraft.trim()
      if (!name) throw new Error('Enter a form name.')
      const keys = questionDraft.map((question) => question.key.trim())
      if (keys.some((key) => !key) || new Set(keys).size !== keys.length)
        throw new Error('Every question needs a unique key.')
      if (keys.some((key) => ['full_name', 'phone', 'email', 'location'].includes(key)))
        throw new Error('Name, phone, email, and location are reserved contact fields.')
      if (questionDraft.some((question) => !question.label.trim()))
        throw new Error('Every question needs a label.')
      if (
        questionDraft.some(
          (question) =>
            ['select', 'multiselect'].includes(question.field_type) &&
            question.options.length === 0,
        )
      )
        throw new Error('Add at least one option to every choice question.')
      const questions = questionDraft.map((question, index) => ({
        ...question,
        key: question.key.trim(),
        label: question.label.trim(),
        sort_order: index,
      }))
      if (formEditorKind === 'create') {
        return marketingCampaignsApi.createLeadForm(campaignId, {
          name,
          source: 'website_form',
          status: formStatusDraft,
          questions,
        })
      }
      if (!selectedForm) throw new Error('Choose a form to edit.')
      return marketingCampaignsApi.updateLeadForm(campaignId, selectedForm.id, {
        name,
        status: formStatusDraft,
        questions,
      })
    },
    onSuccess: async (form) => {
      setFormEditorOpen(false)
      setFormEditorError('')
      setFeedback({
        tone: 'success',
        message:
          formEditorKind === 'create'
            ? 'Enquiry form created.'
            : 'Form details and questions were saved.',
      })
      await Promise.all([
        client.invalidateQueries({
          queryKey: marketingCampaignQueryKeys.leadForms(userId, scopeKey, campaignId),
        }),
        client.invalidateQueries({
          queryKey: marketingCampaignQueryKeys.publicPage(userId, scopeKey, campaignId),
        }),
        client.invalidateQueries({
          queryKey: marketingCampaignQueryKeys.workspace(userId, scopeKey, campaignId),
        }),
      ])
      setSelectedFormId(String(form.id))
    },
    onError: (error) => setFormEditorError(errorMessage(error, 'The form could not be saved.')),
  })
  const routingMutation = useMutation({
    mutationFn: (input: { responder_employee_ids: number[]; auto_assign_leads: boolean }) =>
      marketingCampaignsApi.update(campaignId, input),
    onSuccess: async () => {
      setFeedback({ tone: 'success', message: 'Lead response routing was updated.' })
      await Promise.all([
        client.invalidateQueries({
          queryKey: marketingCampaignQueryKeys.workspace(userId, scopeKey, campaignId),
        }),
        client.invalidateQueries({
          queryKey: [
            ...marketingCampaignQueryKeys.scoped(userId, scopeKey),
            'campaign-record',
            campaignId,
          ],
        }),
      ])
    },
    onError: (error) =>
      setFeedback({
        tone: 'danger',
        message: errorMessage(error, 'Lead routing could not be updated.'),
      }),
  })
  const assignmentMutation = useMutation({
    mutationFn: (vars: { submission: CampaignSubmissionDto; assignedToId: number | null }) =>
      marketingCampaignsApi.assignSubmission(
        campaignId,
        vars.submission.form_id,
        vars.submission.id,
        vars.assignedToId,
      ),
    onSuccess: async () => {
      setFeedback({ tone: 'success', message: 'Lead assignment updated.' })
      await client.invalidateQueries({
        queryKey: marketingCampaignQueryKeys.submissions(
          userId,
          scopeKey,
          campaignId,
          Number(selectedForm?.id ?? 0),
        ),
      })
      await client.invalidateQueries({
        queryKey: marketingCampaignQueryKeys.workspace(userId, scopeKey, campaignId),
      })
    },
    onError: (error) =>
      setFeedback({
        tone: 'danger',
        message: errorMessage(error, 'Lead assignment could not be updated.'),
      }),
  })

  const updateDraft = (
    key: keyof CampaignPublicPageDto,
    value: string | number | boolean | string[] | null,
  ) => {
    setFeedback(null)
    setPageEditorError('')
    setDraft((valueNow) => ({
      ...(currentPage ?? pageDefaults(campaignName)),
      ...valueNow,
      [key]: value,
    }))
    setDirty(true)
  }
  const openPageEditor = () => {
    setDraft({ ...pageDefaults(campaignName), ...currentPage })
    setDirty(true)
    setPageStep(0)
    setPageEditorError('')
    setHeroFile(null)
    setSocialFile(null)
    pageMutation.reset()
    setPageEditorOpen(true)
  }
  const closePageEditor = () => {
    setPageEditorOpen(false)
    setDirty(false)
    setPageEditorError('')
    setHeroFile(null)
    setSocialFile(null)
  }
  const openFormEditor = (kind: 'create' | 'edit', form = selectedForm) => {
    setFormEditorKind(kind)
    setFormNameDraft(kind === 'create' ? campaignName + ' enquiry form' : (form?.name ?? ''))
    setFormStatusDraft(kind === 'create' ? 'draft' : (form?.status ?? 'draft'))
    setQuestionDraft(
      kind === 'create'
        ? starterQuestions.map((question) => ({ ...question, options: [...question.options] }))
        : (form?.questions ?? []).map((question) => ({
            ...question,
            options: [...question.options],
          })),
    )
    setFormEditorError('')
    formDetailsMutation.reset()
    setFormEditorOpen(true)
  }
  const requestSave = async () => {
    const slug = String(pageValue.slug ?? '').trim()
    const headline = String(pageValue.headline ?? '').trim()
    if (!slug || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
      setPageEditorError('Use a URL slug with lowercase letters, numbers, and hyphens.')
      return
    }
    if (!headline) {
      setPageEditorError('Add a headline before saving the page.')
      return
    }
    setPageEditorError('')
    setIsUploadingArtwork(true)
    try {
      let heroImageUrl = String(pageValue.hero_image_url ?? '')
      if (heroFile) {
        heroImageUrl = (await marketingContentApi.uploadFile(heroFile)).url
        setDraft((current) => ({ ...current, hero_image_url: heroImageUrl }))
        setHeroFile(null)
      }
      let socialImageUrl = String(pageValue.social_image_url ?? '')
      if (socialFile) {
        socialImageUrl = (await marketingContentApi.uploadFile(socialFile)).url
        setDraft((current) => ({ ...current, social_image_url: socialImageUrl }))
        setSocialFile(null)
      }
      pageMutation.mutate({
        ...pageValue,
        slug,
        headline,
        hero_image_url: heroImageUrl,
        social_image_url: socialImageUrl,
        lead_form_id: pageValue.lead_form_id ?? null,
      })
    } catch (error) {
      setPageEditorError(errorMessage(error, 'The selected image could not be uploaded.'))
    } finally {
      setIsUploadingArtwork(false)
    }
  }
  const savePublishState = () => {
    if (!currentPage) return
    if (!currentPage.published && campaignQuery.data?.status !== 'active') {
      setConfirmError('Set the campaign to Active before publishing its public page.')
      return
    }
    if (!currentPage.published && !currentPage.claims_verified) {
      setConfirmError('Verify the page claims before publishing.')
      return
    }
    const linkedForm = forms.find((form) => form.id === pageValue.lead_form_id)
    if (!currentPage.published && (!linkedForm || linkedForm.status !== 'active')) {
      setConfirmError('Select an active enquiry form before publishing the public page.')
      return
    }
    setConfirmError('')
    pageMutation.mutate({ published: !currentPage.published })
  }

  if (pageQuery.isLoading && formsQuery.isLoading)
    return (
      <div className="space-y-3">
        <Skeleton className="h-16" />
        <Skeleton className="h-64" />
      </div>
    )
  if (pageQuery.isError && formsQuery.isError)
    return (
      <ErrorState
        title="Campaign page settings could not load"
        error={pageQuery.error}
        action={
          <Button
            variant="outline"
            onClick={() => {
              void pageQuery.refetch()
              void formsQuery.refetch()
            }}
          >
            Try again
          </Button>
        }
      />
    )

  return (
    <div className="space-y-4">
      {pageQuery.isError || formsQuery.isError ? (
        <SectionErrorState
          description="Some public-page tools are unavailable. Other campaign workspace sections remain available."
          error={pageQuery.error ?? formsQuery.error}
          onRetry={() => {
            void pageQuery.refetch()
            void formsQuery.refetch()
          }}
        />
      ) : null}
      {pageQuery.isFetching || formsQuery.isFetching ? (
        <p className="text-caption text-text-secondary" role="status">
          Refreshing campaign page settings…
        </p>
      ) : null}
      {feedback ? (
        <Alert tone={feedback.tone} role={feedback.tone === 'danger' ? 'alert' : 'status'}>
          {feedback.message}
        </Alert>
      ) : null}

      <div className="flex min-w-0 flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-h3 text-text-primary font-semibold">Campaign page and enquiries</h2>
          <p className="text-body-sm text-text-secondary mt-1">
            Manage public campaign content, enquiry forms, responders, and captured leads.
          </p>
        </div>
        {currentPage?.slug ? (
          <a
            href={`https://www.bomachgroup.com/promotions/${currentPage.slug}`}
            target="_blank"
            rel="noreferrer"
            className="text-nav-area-marketing rounded-control border-border-subtle text-label hover:bg-surface-muted inline-flex min-h-10 items-center gap-2 border px-3 font-semibold"
          >
            Preview page <ExternalLink className="size-4" aria-hidden="true" />
          </a>
        ) : null}
      </div>

      <div
        className="border-border-subtle flex min-w-0 gap-1 overflow-x-auto border-b"
        role="tablist"
        aria-label="Campaign page tools"
      >
        {(
          [
            ['page', 'Page content'],
            ['form', 'Lead form'],
            ['routing', 'Lead routing'],
            [
              'submissions',
              `Enquiries${submissionsQuery.data?.count ? ` (${submissionsQuery.data.count})` : ''}`,
            ],
          ] as const
        ).map(([id, text]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
            className={`text-label min-h-11 shrink-0 border-b-2 px-3 font-semibold ${tab === id ? 'border-nav-area-marketing text-nav-area-marketing' : 'text-text-secondary hover:text-text-primary border-transparent'}`}
          >
            {text}
          </button>
        ))}
      </div>

      {tab === 'page' ? (
        <Card className="tablet:p-5 space-y-4 p-4">
          <div className="flex min-w-0 flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <h3 className="text-h3 text-text-primary font-semibold">Public page details</h3>
              <p className="text-body-sm text-text-secondary mt-1">
                Review the campaign page information and edit it when details change.
              </p>
            </div>
            <div className="flex shrink-0 flex-wrap items-center gap-2">
              <StatusChip
                label={currentPage?.published ? 'Published' : 'Draft'}
                tone={currentPage?.published ? 'success' : 'neutral'}
              />
              {(currentPage ? canUpdate : canCreate) ? (
                <Button size="sm" variant="outline" onClick={openPageEditor}>
                  {currentPage ? 'Edit details' : 'Set up page'}
                </Button>
              ) : null}
            </div>
          </div>
          {!currentPage ? (
            <EmptyState
              title="Public page not set up"
              description="Add the page copy, property details, artwork, and enquiry form for this campaign."
              action={
                canCreate ? <Button onClick={openPageEditor}>Set up public page</Button> : undefined
              }
            />
          ) : (
            <div className="space-y-4">
              <SummaryGroup
                title="Page copy"
                rows={[
                  [
                    'Page address',
                    currentPage.slug ? '/promotions/' + currentPage.slug : 'Not provided',
                  ],
                  ['Eyebrow', currentPage.eyebrow],
                  ['Headline', currentPage.headline],
                  ['Subheadline', currentPage.subheadline],
                  ['Description', currentPage.description],
                ]}
              />
              <SummaryGroup
                title="Property and offer"
                rows={[
                  ['Location', currentPage.location],
                  [
                    'Plot size',
                    currentPage.plot_size_sqm ? currentPage.plot_size_sqm + ' sqm' : 'Not recorded',
                  ],
                  [
                    'Promotional limit',
                    currentPage.promotion_limit
                      ? String(currentPage.promotion_limit) + ' plots'
                      : 'No limit recorded',
                  ],
                  ['Standard price', formatNaira(currentPage.standard_price)],
                  ['Promotional price', formatNaira(currentPage.promotion_price)],
                  [
                    'Bonus offer',
                    [
                      currentPage.bonus_blocks ? currentPage.bonus_blocks + ' blocks' : '',
                      currentPage.bonus_text,
                    ]
                      .filter(Boolean)
                      .join(' · '),
                  ],
                ]}
              />
              <SummaryGroup
                title="Contact and location details"
                rows={[
                  ['Phone', currentPage.contact_phone],
                  ['WhatsApp', currentPage.contact_whatsapp],
                  ['Nearby landmarks', currentPage.proximity.join(' · ')],
                  ['Property features', currentPage.features.join(' · ')],
                ]}
              />
              <SummaryGroup
                title="Enquiry and verification"
                rows={[
                  [
                    'Linked form',
                    currentPage.lead_form_name ||
                      forms.find((form) => form.id === currentPage.lead_form_id)?.name ||
                      'No form selected',
                  ],
                  [
                    'Form status',
                    currentPage.lead_form_status
                      ? label(currentPage.lead_form_status)
                      : 'Not available',
                  ],
                  ['Claims review', currentPage.claims_verified ? 'Verified' : 'Needs review'],
                  ['Publication', currentPage.published ? 'Published' : 'Draft'],
                ]}
              />
              <div className="tablet:grid-cols-2 grid min-w-0 grid-cols-1 gap-3">
                <ImageSummary title="Hero artwork" url={currentPage.hero_image_url} />
                <ImageSummary title="Social sharing artwork" url={currentPage.social_image_url} />
              </div>
              <SummaryGroup
                title="Social sharing preview"
                rows={[
                  ['Title', currentPage.social_title],
                  ['Description', currentPage.social_description],
                ]}
              />
              <div className="border-border-subtle flex min-w-0 flex-wrap justify-end gap-2 border-t pt-4">
                {canUpdate ? (
                  <Button
                    variant="outline"
                    disabled={pageMutation.isPending}
                    onClick={() => {
                      setConfirmError('')
                      setConfirmAction('publish')
                    }}
                  >
                    {currentPage.published ? 'Unpublish page' : 'Publish page'}
                  </Button>
                ) : null}
                {canDelete ? (
                  <Button
                    variant="danger"
                    disabled={deletePageMutation.isPending}
                    onClick={() => {
                      setConfirmError('')
                      setConfirmAction('delete')
                    }}
                    leadingIcon={<Trash2 className="size-4" aria-hidden="true" />}
                  >
                    Delete page
                  </Button>
                ) : null}
              </div>
            </div>
          )}
        </Card>
      ) : null}

      {tab === 'form' ? (
        <Card className="tablet:p-5 space-y-4 p-4">
          <div className="flex min-w-0 flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <h3 className="text-h3 text-text-primary font-semibold">Lead qualification forms</h3>
              <p className="text-body-sm text-text-secondary mt-1">
                Review the visitor questions and form status. Changes are made in the form editor.
              </p>
            </div>
            {canCreate ? (
              <Button
                size="sm"
                onClick={() => openFormEditor('create')}
                leadingIcon={<Plus className="size-4" aria-hidden="true" />}
              >
                New form
              </Button>
            ) : null}
          </div>
          {formsQuery.isError ? (
            <SectionErrorState error={formsQuery.error} onRetry={() => void formsQuery.refetch()} />
          ) : forms.length === 0 ? (
            <EmptyState
              title="No lead forms yet"
              description="Create a form to receive enquiries from this campaign page."
              action={
                canCreate ? (
                  <Button onClick={() => openFormEditor('create')}>Create form</Button>
                ) : undefined
              }
            />
          ) : (
            <>
              <FormControl id="campaign-form-select" label="Form">
                <DropdownSelect
                  value={selectedFormId === null ? String(forms[0].id) : selectedFormId}
                  options={forms.map((form) => ({
                    value: String(form.id),
                    label: form.name + ' · ' + label(form.status),
                  }))}
                  onChange={setSelectedFormId}
                  searchable
                />
              </FormControl>
              {selectedForm ? (
                <div className="space-y-4">
                  <Card className="bg-surface-muted space-y-4 p-4" elevation="none">
                    <div className="flex min-w-0 flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-caption text-text-secondary">Form name</p>
                        <h4 className="text-h3 text-text-primary mt-1 font-semibold break-words">
                          {selectedForm.name}
                        </h4>
                      </div>
                      <StatusChip
                        label={label(selectedForm.status)}
                        tone={
                          selectedForm.status === 'active'
                            ? 'success'
                            : selectedForm.status === 'paused'
                              ? 'warning'
                              : 'neutral'
                        }
                      />
                    </div>
                    <div className="border-border-subtle flex flex-wrap items-center justify-between gap-3 border-t pt-3">
                      <p className="text-caption text-text-secondary">
                        {selectedForm.questions.length} questions · {label(selectedForm.source)}
                      </p>
                      {canUpdate ? (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => openFormEditor('edit', selectedForm)}
                        >
                          Edit form
                        </Button>
                      ) : null}
                    </div>
                  </Card>
                  <div className="space-y-2">
                    <h4 className="text-label text-text-primary font-semibold">Questions</h4>
                    {selectedForm.questions.length ? (
                      <ol className="divide-border-subtle rounded-control border-border-subtle divide-y border">
                        {selectedForm.questions.map((question, index) => (
                          <li key={question.id ?? question.key} className="flex min-w-0 gap-3 p-3">
                            <span className="bg-nav-area-marketing-soft text-nav-area-marketing rounded-control text-caption flex size-8 shrink-0 items-center justify-center font-semibold">
                              {index + 1}
                            </span>
                            <div className="min-w-0 flex-1">
                              <div className="flex min-w-0 flex-wrap items-start justify-between gap-2">
                                <p className="text-body-sm text-text-primary min-w-0 font-semibold break-words">
                                  {question.label}
                                </p>
                                <div className="flex shrink-0 flex-wrap gap-1.5">
                                  {question.required ? (
                                    <StatusChip label="Required" tone="info" dense />
                                  ) : null}
                                  {!question.is_active ? (
                                    <StatusChip label="Inactive" tone="neutral" dense />
                                  ) : null}
                                </div>
                              </div>
                              <p className="text-caption text-text-secondary mt-1">
                                {label(question.field_type)}
                                {question.options.length
                                  ? ' · ' +
                                    question.options
                                      .map((option) =>
                                        typeof option === 'string' ? option : option.label,
                                      )
                                      .join(', ')
                                  : ''}
                              </p>
                              {question.help_text ? (
                                <p className="text-caption text-text-secondary mt-1">
                                  {question.help_text}
                                </p>
                              ) : null}
                            </div>
                          </li>
                        ))}
                      </ol>
                    ) : (
                      <EmptyState
                        title="No additional questions"
                        description="The form still collects standard contact details. Add questions if this campaign needs qualification information."
                      />
                    )}
                  </div>
                </div>
              ) : null}
            </>
          )}
        </Card>
      ) : null}

      {tab === 'routing' ? (
        <RoutingPanel
          key={`${campaignQuery.data?.id ?? 'loading'}:${(campaignQuery.data?.responder_employee_ids ?? []).join(',')}:${campaignQuery.data?.auto_assign_leads ?? true}`}
          campaign={campaignQuery.data}
          options={routingQuery.data}
          loading={routingQuery.isLoading}
          error={routingQuery.error}
          canUpdate={canUpdate}
          busy={routingMutation.isPending}
          onRetry={() => void routingQuery.refetch()}
          onSave={(responderIds, autoAssign) =>
            routingMutation.mutate({
              responder_employee_ids: responderIds,
              auto_assign_leads: autoAssign,
            })
          }
        />
      ) : null}

      {tab === 'submissions' ? (
        <Card className="tablet:p-5 space-y-4 p-4">
          <div>
            <h3 className="text-h3 text-text-primary font-semibold">Captured enquiries</h3>
            <p className="text-body-sm text-text-secondary mt-1">
              Review new submissions and assign them to campaign responders.
            </p>
          </div>
          {forms.length ? (
            <div className="tablet:grid-cols-[minmax(0,1fr)_minmax(15rem,0.7fr)] grid min-w-0 grid-cols-1 gap-3">
              <FormControl id="campaign-submissions-form" label="Lead form">
                <DropdownSelect
                  value={selectedFormId === null ? String(forms[0].id) : selectedFormId}
                  options={forms.map((form) => ({ value: String(form.id), label: form.name }))}
                  onChange={(value) => {
                    setSelectedFormId(value)
                    setSelectedSubmission(null)
                  }}
                />
              </FormControl>
              <FormControl id="campaign-submissions-search" label="Find an enquiry">
                <TextInput
                  value={searchText}
                  onChange={(event) => setSearchText(event.target.value)}
                  placeholder="Name or phone"
                />
              </FormControl>
            </div>
          ) : null}
          {!forms.length ? (
            <EmptyState
              title="No forms to review"
              description="Create a campaign lead form before submissions can be received."
            />
          ) : submissionsQuery.isLoading ? (
            <Skeleton className="h-48" />
          ) : submissionsQuery.isError ? (
            <SectionErrorState
              error={submissionsQuery.error}
              onRetry={() => void submissionsQuery.refetch()}
            />
          ) : (submissionsQuery.data?.items ?? []).length === 0 ? (
            <EmptyState
              title="No enquiries found"
              description="Submissions will appear here after someone completes the public form."
            />
          ) : (
            <ul className="space-y-3">
              {(submissionsQuery.data?.items ?? []).map((submission) => (
                <SubmissionCard
                  key={submission.id}
                  submission={submission}
                  assignees={routingQuery.data?.assignees ?? routingQuery.data?.responders ?? []}
                  selected={selectedSubmission?.id === submission.id}
                  onSelect={() =>
                    setSelectedSubmission((previous) =>
                      previous?.id === submission.id ? null : submission,
                    )
                  }
                  onAssign={(assignedToId) =>
                    assignmentMutation.mutate({ submission, assignedToId })
                  }
                  assigning={assignmentMutation.isPending}
                />
              ))}
            </ul>
          )}
          {selectedSubmission ? (
            <AssignmentHistory
              submission={selectedSubmission}
              data={historyQuery.data?.results ?? []}
              loading={historyQuery.isLoading}
              error={historyQuery.error}
              onRetry={() => void historyQuery.refetch()}
            />
          ) : null}
          {assignmentMutation.isError ? (
            <SectionErrorState
              description="Assignment was not changed. You can retry without losing the current list."
              error={assignmentMutation.error}
              onRetry={() => assignmentMutation.reset()}
            />
          ) : null}
        </Card>
      ) : null}

      <Dialog
        open={pageEditorOpen}
        onOpenChange={(open) => {
          if (!open && !pageMutation.isPending && !isUploadingArtwork) closePageEditor()
        }}
        title={currentPage ? 'Edit public campaign page' : 'Set up public campaign page'}
        description="Keep the public page, offer, and enquiry details accurate for prospective customers."
        size="xl"
        fitContent
        dismissDisabled={pageMutation.isPending || isUploadingArtwork}
        footer={
          <div className="flex w-full flex-wrap items-center justify-between gap-2">
            <div>
              {pageStep > 0 ? (
                <Button
                  variant="outline"
                  disabled={pageMutation.isPending || isUploadingArtwork}
                  onClick={() => setPageStep((step) => step - 1)}
                >
                  Back
                </Button>
              ) : null}
            </div>
            <div className="flex flex-wrap justify-end gap-2">
              <Button
                variant="outline"
                disabled={pageMutation.isPending || isUploadingArtwork}
                onClick={closePageEditor}
              >
                Cancel
              </Button>
              {pageStep < 2 ? (
                <Button onClick={() => setPageStep((step) => Math.min(2, step + 1))}>
                  Continue
                </Button>
              ) : (
                <Button
                  isLoading={pageMutation.isPending || isUploadingArtwork}
                  onClick={() => void requestSave()}
                >
                  {currentPage ? 'Save page' : 'Create page'}
                </Button>
              )}
            </div>
          </div>
        }
      >
        <div className="space-y-5">
          {pageEditorError ? (
            <Alert tone="danger" role="alert">
              {pageEditorError}
            </Alert>
          ) : null}
          <div
            className="tablet:grid-cols-3 grid min-w-0 grid-cols-1 gap-2"
            role="tablist"
            aria-label="Public page editing steps"
          >
            {['Page copy', 'Property and contact', 'Artwork and enquiry'].map((step, index) => (
              <button
                key={step}
                type="button"
                role="tab"
                aria-selected={pageStep === index}
                onClick={() => setPageStep(index)}
                className={
                  pageStep === index
                    ? 'rounded-control border-nav-area-marketing bg-nav-area-marketing-soft text-caption text-nav-area-marketing min-h-11 border px-3 font-semibold'
                    : 'rounded-control border-border-subtle text-caption text-text-secondary hover:bg-surface-muted min-h-11 border px-3 font-semibold'
                }
              >
                <span className="mr-2">{index + 1}.</span>
                {step}
              </button>
            ))}
          </div>
          {pageStep === 0 ? (
            <FormSection className="space-y-4">
              <div className="tablet:grid-cols-2 grid min-w-0 grid-cols-1 gap-4">
                <FormControl
                  id="campaign-page-slug"
                  label="URL slug"
                  required
                  description="Used in the public page address."
                >
                  <TextInput
                    value={String(pageValue.slug ?? '')}
                    onChange={(event) =>
                      updateDraft(
                        'slug',
                        event.target.value
                          .toLowerCase()
                          .trim()
                          .replace(/[^a-z0-9-]/g, '-'),
                      )
                    }
                  />
                </FormControl>
                <FormControl id="campaign-page-eyebrow" label="Eyebrow">
                  <TextInput
                    value={String(pageValue.eyebrow ?? '')}
                    onChange={(event) => updateDraft('eyebrow', event.target.value)}
                  />
                </FormControl>
                <FormControl id="campaign-page-headline" label="Headline" required>
                  <TextInput
                    value={String(pageValue.headline ?? '')}
                    onChange={(event) => updateDraft('headline', event.target.value)}
                  />
                </FormControl>
                <FormControl id="campaign-page-subheadline" label="Subheadline">
                  <TextInput
                    value={String(pageValue.subheadline ?? '')}
                    onChange={(event) => updateDraft('subheadline', event.target.value)}
                  />
                </FormControl>
              </div>
              <FormControl id="campaign-page-description" label="Description">
                <TextArea
                  rows={5}
                  value={String(pageValue.description ?? '')}
                  onChange={(event) => updateDraft('description', event.target.value)}
                />
              </FormControl>
            </FormSection>
          ) : null}
          {pageStep === 1 ? (
            <FormSection className="space-y-4">
              <div className="tablet:grid-cols-2 grid min-w-0 grid-cols-1 gap-4">
                <FormControl id="campaign-page-location" label="Location">
                  <TextInput
                    value={String(pageValue.location ?? '')}
                    onChange={(event) => updateDraft('location', event.target.value)}
                  />
                </FormControl>
                <FormControl id="campaign-page-plot-size" label="Plot size (sqm)">
                  <TextInput
                    type="number"
                    min="0"
                    value={String(pageValue.plot_size_sqm ?? 0)}
                    onChange={(event) => updateDraft('plot_size_sqm', Number(event.target.value))}
                  />
                </FormControl>
                <FormControl id="campaign-page-limit" label="Promotional limit">
                  <TextInput
                    type="number"
                    min="0"
                    value={String(pageValue.promotion_limit ?? 0)}
                    onChange={(event) => updateDraft('promotion_limit', Number(event.target.value))}
                  />
                </FormControl>
                <FormControl id="campaign-page-standard-price" label="Standard price (NGN)">
                  <TextInput
                    inputMode="decimal"
                    value={String(pageValue.standard_price ?? '')}
                    onChange={(event) => updateDraft('standard_price', event.target.value)}
                  />
                </FormControl>
                <FormControl id="campaign-page-promo-price" label="Promotional price (NGN)">
                  <TextInput
                    inputMode="decimal"
                    value={String(pageValue.promotion_price ?? '')}
                    onChange={(event) => updateDraft('promotion_price', event.target.value)}
                  />
                </FormControl>
                <FormControl id="campaign-page-bonus-blocks" label="Bonus blocks">
                  <TextInput
                    type="number"
                    min="0"
                    value={String(pageValue.bonus_blocks ?? 0)}
                    onChange={(event) => updateDraft('bonus_blocks', Number(event.target.value))}
                  />
                </FormControl>
                <FormControl id="campaign-page-bonus-text" label="Bonus offer">
                  <TextInput
                    value={String(pageValue.bonus_text ?? '')}
                    onChange={(event) => updateDraft('bonus_text', event.target.value)}
                  />
                </FormControl>
                <FormControl id="campaign-page-phone" label="Contact phone">
                  <TextInput
                    type="tel"
                    value={String(pageValue.contact_phone ?? '')}
                    onChange={(event) => updateDraft('contact_phone', event.target.value)}
                  />
                </FormControl>
                <FormControl id="campaign-page-whatsapp" label="WhatsApp number">
                  <TextInput
                    type="tel"
                    value={String(pageValue.contact_whatsapp ?? '')}
                    onChange={(event) => updateDraft('contact_whatsapp', event.target.value)}
                  />
                </FormControl>
              </div>
              <div className="tablet:grid-cols-2 grid min-w-0 grid-cols-1 gap-4">
                <FormControl
                  id="campaign-page-proximity"
                  label="Nearby landmarks"
                  description="Enter one landmark per line."
                >
                  <TextArea
                    rows={4}
                    value={lines(pageValue.proximity)}
                    onChange={(event) => updateDraft('proximity', fromLines(event.target.value))}
                  />
                </FormControl>
                <FormControl
                  id="campaign-page-features"
                  label="Property features"
                  description="Enter one feature per line."
                >
                  <TextArea
                    rows={4}
                    value={lines(pageValue.features)}
                    onChange={(event) => updateDraft('features', fromLines(event.target.value))}
                  />
                </FormControl>
              </div>
            </FormSection>
          ) : null}
          {pageStep === 2 ? (
            <div className="space-y-4">
              <Card className="bg-surface-muted space-y-4 p-4" elevation="none">
                <div className="flex items-center gap-2">
                  <FileImage className="text-nav-area-marketing size-5" aria-hidden="true" />
                  <h3 className="text-label text-text-primary font-semibold">Campaign artwork</h3>
                </div>
                <FormControl id="campaign-page-hero-image" label="Hero image">
                  <MarketingImagePicker
                    id="campaign-page-hero-image"
                    label="Choose hero image"
                    currentUrl={String(pageValue.hero_image_url ?? '')}
                    file={heroFile}
                    onChange={setHeroFile}
                    onClear={() => updateDraft('hero_image_url', '')}
                    disabled={pageMutation.isPending || isUploadingArtwork}
                  />
                </FormControl>
                <div className="tablet:grid-cols-2 grid min-w-0 grid-cols-1 gap-4">
                  <FormControl id="campaign-page-social-title" label="Social title">
                    <TextInput
                      value={String(pageValue.social_title ?? '')}
                      onChange={(event) => updateDraft('social_title', event.target.value)}
                    />
                  </FormControl>
                  <FormControl id="campaign-page-social-image" label="Social sharing image">
                    <MarketingImagePicker
                      id="campaign-page-social-image"
                      label="Choose social sharing image"
                      currentUrl={String(pageValue.social_image_url ?? '')}
                      file={socialFile}
                      onChange={setSocialFile}
                      onClear={() => updateDraft('social_image_url', '')}
                      disabled={pageMutation.isPending || isUploadingArtwork}
                    />
                  </FormControl>
                </div>
                <FormControl id="campaign-page-social-description" label="Social description">
                  <TextArea
                    rows={3}
                    value={String(pageValue.social_description ?? '')}
                    onChange={(event) => updateDraft('social_description', event.target.value)}
                  />
                </FormControl>
                <Link
                  to="/marketing/media"
                  className="text-nav-area-marketing text-label inline-flex min-h-10 items-center font-semibold"
                >
                  Browse the media library{' '}
                  <ExternalLink className="ml-2 size-4" aria-hidden="true" />
                </Link>
              </Card>
              <FormSection className="space-y-4">
                <FormControl id="campaign-public-form" label="Public qualification form">
                  <DropdownSelect
                    aria-label="Public qualification form"
                    value={String(pageValue.lead_form_id ?? '')}
                    options={[
                      { value: '', label: 'No form selected' },
                      ...forms.map((form) => ({
                        value: String(form.id),
                        label: form.name + ' · ' + label(form.status),
                      })),
                    ]}
                    onChange={(value) => updateDraft('lead_form_id', value ? Number(value) : null)}
                  />
                </FormControl>
                <label className="bg-warning-subtle border-warning/30 rounded-control text-body-sm text-text-primary flex cursor-pointer items-start gap-3 border p-3">
                  <input
                    className="accent-primary mt-1 size-4 shrink-0"
                    type="checkbox"
                    checked={Boolean(pageValue.claims_verified)}
                    onChange={(event) => updateDraft('claims_verified', event.target.checked)}
                  />
                  <span>
                    Claims verified. Property, price, location, and offer information have been
                    checked against approved campaign materials.
                  </span>
                </label>
              </FormSection>
            </div>
          ) : null}
        </div>
      </Dialog>

      {confirmAction ? (
        <Dialog
          open
          onOpenChange={(open) => {
            if (!open && !pageMutation.isPending && !deletePageMutation.isPending) {
              setConfirmAction(null)
              setConfirmError('')
            }
          }}
          title={
            confirmAction === 'publish'
              ? currentPage?.published
                ? 'Unpublish campaign page?'
                : 'Publish campaign page?'
              : 'Delete campaign page?'
          }
          description={
            confirmAction === 'delete'
              ? 'The campaign, forms, and captured enquiries will remain.'
              : 'This changes the live page for visitors.'
          }
          size="sm"
          fitContent
          compactOnMobile
          dismissDisabled={pageMutation.isPending || deletePageMutation.isPending}
          footer={
            <div className="flex justify-end gap-2">
              <Button
                variant="outline"
                onClick={() => {
                  setConfirmAction(null)
                  setConfirmError('')
                }}
                disabled={pageMutation.isPending || deletePageMutation.isPending}
              >
                Cancel
              </Button>
              <Button
                variant={confirmAction === 'delete' ? 'danger' : 'primary'}
                isLoading={pageMutation.isPending || deletePageMutation.isPending}
                onClick={() =>
                  confirmAction === 'delete' ? deletePageMutation.mutate() : savePublishState()
                }
              >
                {confirmAction === 'delete'
                  ? 'Delete page'
                  : currentPage?.published
                    ? 'Unpublish'
                    : 'Publish page'}
              </Button>
            </div>
          }
        >
          <div className="space-y-3">
            {confirmError ? (
              <Alert tone="danger" role="alert">
                {confirmError}
              </Alert>
            ) : null}
            <p className="text-body-sm text-text-secondary">
              {confirmAction === 'delete'
                ? 'This removes only the public page configuration.'
                : 'Confirm the change after checking the selected form, campaign status, and verified claims.'}
            </p>
          </div>
        </Dialog>
      ) : null}

      <Dialog
        open={formEditorOpen}
        onOpenChange={(open) => {
          if (!formDetailsMutation.isPending) {
            setFormEditorOpen(open)
            if (!open) setFormEditorError('')
          }
        }}
        title={formEditorKind === 'create' ? 'Create enquiry form' : 'Edit enquiry form'}
        description="Set the form status and the questions visitors answer before submitting an enquiry."
        size="lg"
        fitContent
        compactOnMobile
        dismissDisabled={formDetailsMutation.isPending}
        footer={
          <div className="flex justify-end gap-2">
            <Button
              variant="outline"
              disabled={formDetailsMutation.isPending}
              onClick={() => {
                setFormEditorOpen(false)
                setFormEditorError('')
              }}
            >
              Cancel
            </Button>
            <Button
              isLoading={formDetailsMutation.isPending}
              disabled={formEditorKind === 'create' ? !canCreate : !canUpdate}
              onClick={() => {
                setFormEditorError('')
                formDetailsMutation.mutate()
              }}
            >
              {formEditorKind === 'create' ? 'Create form' : 'Save form'}
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          {formEditorError ? (
            <Alert tone="danger" role="alert">
              {formEditorError}
            </Alert>
          ) : null}
          <FormSection className="space-y-4">
            <div className="tablet:grid-cols-2 grid min-w-0 grid-cols-1 gap-3">
              <FormControl id="campaign-form-editor-name" label="Form name" required>
                <TextInput
                  value={formNameDraft}
                  maxLength={255}
                  disabled={formEditorKind === 'create' ? !canCreate : !canUpdate}
                  onChange={(event) => setFormNameDraft(event.target.value)}
                />
              </FormControl>
              <FormControl id="campaign-form-editor-status" label="Status">
                <DropdownSelect
                  disabled={formEditorKind === 'create' ? !canCreate : !canUpdate}
                  value={formStatusDraft}
                  options={['draft', 'active', 'paused', 'archived'].map((status) => ({
                    value: status,
                    label: label(status),
                  }))}
                  onChange={setFormStatusDraft}
                />
              </FormControl>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-label text-text-primary font-semibold">Questions</h3>
              <Button
                size="sm"
                variant="outline"
                disabled={formEditorKind === 'create' ? !canCreate : !canUpdate}
                leadingIcon={<Plus className="size-4" aria-hidden="true" />}
                onClick={() =>
                  setQuestionDraft((current) => [
                    ...current,
                    {
                      key: 'question_' + (current.length + 1),
                      label: '',
                      field_type: 'text',
                      required: false,
                      options: [],
                      help_text: '',
                      placeholder: '',
                      sort_order: current.length,
                      is_active: true,
                    },
                  ])
                }
              >
                Add question
              </Button>
            </div>
            {questionDraft.length ? (
              <ol className="space-y-3">
                {questionDraft.map((question, index) => {
                  const editable = formEditorKind === 'create' ? canCreate : canUpdate
                  return (
                    <li
                      key={question.id ?? question.key + '-' + index}
                      className="rounded-control border-border-subtle min-w-0 space-y-3 border p-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-label text-text-primary font-semibold">
                          Question {index + 1}
                        </p>
                        <Button
                          variant="ghost"
                          size="sm"
                          disabled={!editable}
                          onClick={() =>
                            setQuestionDraft((current) =>
                              current.filter((_, questionIndex) => questionIndex !== index),
                            )
                          }
                          leadingIcon={<Trash2 className="size-4" aria-hidden="true" />}
                        >
                          Remove
                        </Button>
                      </div>
                      <div className="tablet:grid-cols-2 grid min-w-0 grid-cols-1 gap-3">
                        <FormControl
                          id={'campaign-form-question-' + index + '-key'}
                          label="Field key"
                          required
                        >
                          <TextInput
                            disabled={!editable}
                            value={question.key}
                            onChange={(event) =>
                              setQuestionDraft((current) =>
                                current.map((item, questionIndex) =>
                                  questionIndex === index
                                    ? {
                                        ...item,
                                        key: event.target.value
                                          .toLowerCase()
                                          .replace(/[^a-z0-9_]/g, '_'),
                                      }
                                    : item,
                                ),
                              )
                            }
                          />
                        </FormControl>
                        <FormControl
                          id={'campaign-form-question-' + index + '-type'}
                          label="Answer type"
                        >
                          <DropdownSelect
                            disabled={!editable}
                            value={question.field_type}
                            options={[
                              'text',
                              'textarea',
                              'number',
                              'date',
                              'select',
                              'multiselect',
                              'checkbox',
                              'email',
                              'phone',
                            ].map((type) => ({ value: type, label: label(type) }))}
                            onChange={(field_type) =>
                              setQuestionDraft((current) =>
                                current.map((item, questionIndex) =>
                                  questionIndex === index
                                    ? {
                                        ...item,
                                        field_type,
                                        options: ['select', 'multiselect'].includes(field_type)
                                          ? item.options
                                          : [],
                                      }
                                    : item,
                                ),
                              )
                            }
                          />
                        </FormControl>
                      </div>
                      <FormControl
                        id={'campaign-form-question-' + index + '-label'}
                        label="Question"
                        required
                      >
                        <TextInput
                          disabled={!editable}
                          value={question.label}
                          onChange={(event) =>
                            setQuestionDraft((current) =>
                              current.map((item, questionIndex) =>
                                questionIndex === index
                                  ? { ...item, label: event.target.value }
                                  : item,
                              ),
                            )
                          }
                        />
                      </FormControl>
                      {['select', 'multiselect'].includes(question.field_type) ? (
                        <FormControl
                          id={'campaign-form-question-' + index + '-options'}
                          label="Answer options"
                          description="One option per line."
                          required
                        >
                          <TextArea
                            disabled={!editable}
                            rows={3}
                            value={question.options
                              .map((option) => (typeof option === 'string' ? option : option.label))
                              .join('\n')}
                            onChange={(event) =>
                              setQuestionDraft((current) =>
                                current.map((item, questionIndex) =>
                                  questionIndex === index
                                    ? { ...item, options: fromLines(event.target.value) }
                                    : item,
                                ),
                              )
                            }
                          />
                        </FormControl>
                      ) : null}
                      <div className="tablet:grid-cols-2 grid min-w-0 grid-cols-1 gap-3">
                        <FormControl
                          id={'campaign-form-question-' + index + '-help'}
                          label="Help text"
                        >
                          <TextInput
                            disabled={!editable}
                            value={question.help_text}
                            onChange={(event) =>
                              setQuestionDraft((current) =>
                                current.map((item, questionIndex) =>
                                  questionIndex === index
                                    ? { ...item, help_text: event.target.value }
                                    : item,
                                ),
                              )
                            }
                          />
                        </FormControl>
                        <FormControl
                          id={'campaign-form-question-' + index + '-placeholder'}
                          label="Placeholder"
                        >
                          <TextInput
                            disabled={!editable}
                            value={question.placeholder}
                            onChange={(event) =>
                              setQuestionDraft((current) =>
                                current.map((item, questionIndex) =>
                                  questionIndex === index
                                    ? { ...item, placeholder: event.target.value }
                                    : item,
                                ),
                              )
                            }
                          />
                        </FormControl>
                      </div>
                      <div className="flex flex-wrap gap-x-5 gap-y-2">
                        <label className="text-body-sm text-text-primary flex items-start gap-2">
                          <input
                            type="checkbox"
                            disabled={!editable}
                            className="accent-primary mt-1 size-4"
                            checked={question.required}
                            onChange={(event) =>
                              setQuestionDraft((current) =>
                                current.map((item, questionIndex) =>
                                  questionIndex === index
                                    ? { ...item, required: event.target.checked }
                                    : item,
                                ),
                              )
                            }
                          />
                          Required answer
                        </label>
                        <label className="text-body-sm text-text-primary flex items-start gap-2">
                          <input
                            type="checkbox"
                            disabled={!editable}
                            className="accent-primary mt-1 size-4"
                            checked={question.is_active}
                            onChange={(event) =>
                              setQuestionDraft((current) =>
                                current.map((item, questionIndex) =>
                                  questionIndex === index
                                    ? { ...item, is_active: event.target.checked }
                                    : item,
                                ),
                              )
                            }
                          />
                          Question is active
                        </label>
                      </div>
                    </li>
                  )
                })}
              </ol>
            ) : (
              <EmptyState
                title="No additional questions"
                description="The form still collects standard contact details. Add questions if the campaign needs qualification information."
              />
            )}
          </FormSection>
        </div>
      </Dialog>
    </div>
  )
}

function RoutingPanel({
  campaign,
  options,
  loading,
  error,
  canUpdate,
  busy,
  onRetry,
  onSave,
}: {
  campaign?: {
    responder_employee_ids?: number[]
    responder_names?: string[]
    auto_assign_leads?: boolean
    created_by_employee_id?: number | null
    created_by_name?: string | null
  }
  options?: {
    responders: Array<{ id: number; name: string; branch_id: number | null }>
    assignees: Array<{ id: number; name: string; branch_id: number | null }>
  }
  loading: boolean
  error: unknown
  canUpdate: boolean
  busy: boolean
  onRetry: () => void
  onSave: (responderIds: number[], autoAssign: boolean) => void
}) {
  const [selected, setSelected] = useState<number[]>(campaign?.responder_employee_ids ?? [])
  const [autoAssign, setAutoAssign] = useState(campaign?.auto_assign_leads ?? true)
  const employees = options?.responders ?? []
  if (loading) return <Skeleton className="h-52" />
  if (error) return <SectionErrorState error={error} onRetry={onRetry} />
  return (
    <Card className="tablet:p-5 space-y-4 p-4">
      <div>
        <h3 className="text-h3 text-text-primary font-semibold">Lead response team</h3>
        <p className="text-body-sm text-text-secondary mt-1">
          Choose eligible campaign responders. This controls lead assignment and response
          notifications.
        </p>
      </div>
      <div>
        <p className="text-control-label text-text-secondary mb-1.5 font-bold">Responders</p>
        <div className="tablet:grid-cols-2 grid min-w-0 grid-cols-1 gap-2">
          {employees.map((person) => (
            <label
              key={person.id}
              className="border-border-subtle rounded-control flex min-h-11 min-w-0 cursor-pointer items-center gap-3 border px-3 py-2"
            >
              <input
                type="checkbox"
                checked={selected.includes(person.id)}
                disabled={!canUpdate || busy}
                onChange={(event) =>
                  setSelected((current) =>
                    event.target.checked
                      ? [...current, person.id]
                      : current.filter((id) => id !== person.id),
                  )
                }
                className="accent-primary size-4 shrink-0"
              />
              <span className="text-body-sm text-text-primary min-w-0 truncate">{person.name}</span>
            </label>
          ))}
        </div>
      </div>
      {!employees.length ? (
        <EmptyState
          title="No eligible responders"
          description="No employees with the required lead permissions are available in this campaign scope."
        />
      ) : null}
      <label className="rounded-control border-border-subtle flex cursor-pointer items-start gap-3 border p-3">
        <input
          className="accent-primary mt-1 size-4 shrink-0"
          type="checkbox"
          checked={autoAssign}
          disabled={!canUpdate || !selected.length || busy}
          onChange={(event) => setAutoAssign(event.target.checked)}
        />
        <span className="text-body-sm text-text-primary">
          <span className="font-semibold">Auto-assign new enquiries</span>
          <span className="text-caption text-text-secondary mt-1 block">
            Round-robin assignment across selected responders.
          </span>
        </span>
      </label>
      {selected.length === 0 ? (
        <Alert tone="warning">
          {campaign?.created_by_employee_id
            ? `Creator fallback: ${campaign.created_by_name || 'campaign creator'} receives new enquiries.`
            : 'Add an eligible responder before activating the public form.'}
        </Alert>
      ) : null}
      <div className="border-border-subtle flex justify-end border-t pt-3">
        <Button
          disabled={!canUpdate || !options}
          isLoading={busy}
          onClick={() => onSave(selected, autoAssign)}
        >
          Save routing
        </Button>
      </div>
    </Card>
  )
}

function SubmissionCard({
  submission,
  assignees,
  selected,
  onSelect,
  onAssign,
  assigning,
}: {
  submission: CampaignSubmissionDto
  assignees: Array<{ id: number; name: string; branch_id: number | null }>
  selected: boolean
  onSelect: () => void
  onAssign: (id: number | null) => void
  assigning: boolean
}) {
  return (
    <li>
      <Card className="tablet:p-4 space-y-3 p-3">
        <div className="flex min-w-0 flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h4 className="text-label text-text-primary font-semibold">{submission.full_name}</h4>
              <StatusChip
                label={label(submission.status)}
                tone={submission.status === 'won' ? 'success' : 'neutral'}
                dense
              />
              {submission.possible_duplicate_of ? (
                <StatusChip label="Possible duplicate" tone="warning" dense />
              ) : null}
            </div>
            <p className="text-body-sm text-text-secondary mt-1 break-all">
              {submission.phone}
              {submission.email ? ` · ${submission.email}` : ''}
            </p>
            <p className="text-caption text-text-secondary mt-1">
              {submission.location || 'Location not provided'} · Received{' '}
              {new Date(submission.submitted_at).toLocaleString('en-NG')}
            </p>
          </div>
          <Button
            size="sm"
            variant="outline"
            onClick={onSelect}
            leadingIcon={<History className="size-4" aria-hidden="true" />}
          >
            {selected ? 'Hide assignment history' : 'Assignment history'}
          </Button>
        </div>
        <div className="tablet:grid-cols-[minmax(0,1fr)_auto] tablet:items-end grid min-w-0 grid-cols-1 gap-3">
          <FormControl id={`submission-assignee-${submission.id}`} label="Assigned responder">
            <DropdownSelect
              disabled={assigning}
              value={submission.assigned_to_id ? String(submission.assigned_to_id) : ''}
              options={[
                { value: '', label: 'Unassigned' },
                ...assignees.map((item) => ({ value: String(item.id), label: item.name })),
              ]}
              onChange={(value) => onAssign(value ? Number(value) : null)}
            />
          </FormControl>
          <Link
            className="rounded-control border-border-strong bg-surface text-text-primary focus-visible:shadow-focus-ring text-caption inline-flex min-h-9 items-center justify-center border px-3 font-semibold"
            to="/marketing/leads-detail"
            search={{ id: String(submission.lead_id) }}
          >
            Open lead
          </Link>
        </div>
        {Object.keys(submission.answers).length ? (
          <details className="rounded-control bg-surface-muted p-3">
            <summary className="text-label text-text-primary cursor-pointer font-semibold">
              Qualification answers
            </summary>
            <dl className="tablet:grid-cols-2 mt-3 grid min-w-0 grid-cols-1 gap-2">
              {Object.entries(submission.answers).map(([key, value]) => (
                <div key={key}>
                  <dt className="text-caption text-text-secondary">{label(key)}</dt>
                  <dd className="text-body-sm text-text-primary break-words">
                    {Array.isArray(value) ? value.join(', ') : String(value ?? '—')}
                  </dd>
                </div>
              ))}
            </dl>
          </details>
        ) : null}
      </Card>
    </li>
  )
}

function AssignmentHistory({
  submission,
  data,
  loading,
  error,
  onRetry,
}: {
  submission: CampaignSubmissionDto
  data: Array<{
    id: number
    previous_assignee_name: string | null
    assignee_name: string | null
    actor_name: string
    source: string
    created_at: string
  }>
  loading: boolean
  error: unknown
  onRetry: () => void
}) {
  return (
    <Card className="space-y-3 p-4">
      <div>
        <h4 className="text-label text-text-primary font-semibold">
          Assignment history · {submission.full_name}
        </h4>
        <p className="text-caption text-text-secondary mt-1">
          Assignment changes recorded for this enquiry.
        </p>
      </div>
      {loading ? (
        <Skeleton className="h-20" />
      ) : error ? (
        <SectionErrorState error={error} onRetry={onRetry} />
      ) : data.length ? (
        <ol className="divide-border-subtle divide-y">
          {data.map((row) => (
            <li key={row.id} className="py-3 first:pt-0">
              <p className="text-body-sm text-text-primary">
                {row.previous_assignee_name || 'Unassigned'} <span aria-hidden="true">→</span>{' '}
                {row.assignee_name || 'Unassigned'}
              </p>
              <p className="text-caption text-text-secondary mt-1">
                {row.actor_name || 'Team member'} · {label(row.source)} ·{' '}
                {new Date(row.created_at).toLocaleString('en-NG')}
              </p>
            </li>
          ))}
        </ol>
      ) : (
        <p className="text-body-sm text-text-secondary">No assignment changes recorded.</p>
      )}
    </Card>
  )
}
