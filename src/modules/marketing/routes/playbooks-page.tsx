import { Children, useState, type FormEvent, type ReactNode } from 'react'
import { useForm } from '@tanstack/react-form'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { Archive, BookOpen, Clipboard, Plus, Search } from 'lucide-react'

import { authSessionQueryOptions, hasPermission } from '@/shared/auth/session'
import { presentError } from '@/shared/errors'
import { useToast } from '@/shared/feedback/use-toast'
import { Alert } from '@/shared/ui/alert'
import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'
import { CreationFlowActions, CreationFlowStepper } from '@/shared/ui/creation-flow'
import { Dialog } from '@/shared/ui/dialog'
import { DropdownSelect } from '@/shared/ui/dropdown-select'
import { EmptyState, SectionErrorState, Skeleton } from '@/shared/ui/feedback-states'
import { FormControl, TextArea, TextInput } from '@/shared/ui/form-control'
import { FormSection } from '@/shared/ui/form-section'
import { PageLayout } from '@/shared/ui/page-layout'
import { StatusChip, type StatusTone } from '@/shared/ui/status-chip'
import {
  PLAYBOOK_DIVISIONS,
  PLAYBOOK_PERSONAS,
  PLAYBOOK_STAGES,
  PLAYBOOK_STATUSES,
  playbooksApi,
  type SalesPlaybook,
  type SalesPlaybookDraft,
} from '../features/playbooks/playbooks.api'
import { playbookKeys, playbookQueries } from '../features/playbooks/playbooks.queries'
import type { MarketingPlaybooksSearch } from '../features/playbooks/playbooks.search'

function statusTone(status: string): StatusTone {
  return status === 'active' ? 'success' : status === 'draft' ? 'warning' : 'neutral'
}

function RetryError({
  title,
  message,
  onRetry,
  compact = false,
}: {
  title: string
  message: string
  onRetry: () => void
  compact?: boolean
}) {
  return (
    <SectionErrorState
      title={title}
      description={message}
      onRetry={onRetry}
      className={compact ? 'py-2' : undefined}
    />
  )
}

function MarketingStatusChip({ tone, children }: { tone: StatusTone; children: ReactNode }) {
  return <StatusChip tone={tone} label={Children.toArray(children).join('')} />
}

function initialDraft(playbook?: SalesPlaybook): SalesPlaybookDraft {
  return {
    title: playbook?.title ?? '',
    division: playbook?.division ?? 'real_estate',
    stage: playbook?.stage ?? 'discovery',
    persona: playbook?.persona ?? 'individual_buyer',
    objective: playbook?.objective ?? '',
    opening_script: playbook?.opening_script ?? '',
    questions: playbook?.questions ?? [],
    proof_to_use: playbook?.proof_to_use ?? '',
    primary_cta: playbook?.primary_cta ?? '',
    exit_criteria: playbook?.exit_criteria ?? '',
    status: playbook?.status === 'active' ? 'active' : 'draft',
  }
}

const PLAYBOOK_EDITOR_STEPS = [
  {
    id: 'setup',
    label: 'Guide setup',
    compactLabel: 'Setup',
    title: 'Define the guide',
    detail: 'Set its title, division, sales stage, and customer profile.',
  },
  {
    id: 'conversation',
    label: 'Conversation guide',
    compactLabel: 'Guide',
    title: 'Build the conversation',
    detail: 'Add the objective, questions, proof, and next step.',
  },
] as const

function PlaybookEditor({
  playbook,
  saving,
  error,
  onClose,
  onSave,
}: {
  playbook?: SalesPlaybook
  saving: boolean
  error: string
  onClose: () => void
  onSave: (draft: SalesPlaybookDraft) => Promise<void>
}) {
  const [step, setStep] = useState(0)
  const [validation, setValidation] = useState('')
  const [validationField, setValidationField] = useState<'title' | 'objective' | null>(null)
  const form = useForm({
    defaultValues: initialDraft(playbook),
    onSubmit: async ({ value }) => {
      if (step === 0) {
        if (!value.title.trim()) {
          setValidationField('title')
          setValidation('Enter a title for this playbook.')
          return
        }
        setValidation('')
        setValidationField(null)
        setStep(1)
        return
      }
      if (!value.objective.trim()) {
        setValidationField('objective')
        setValidation('Describe the sales objective for this guide.')
        return
      }
      setValidation('')
      setValidationField(null)
      await onSave({ ...value, title: value.title.trim(), objective: value.objective.trim() })
    },
  })
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    event.stopPropagation()
    void form.handleSubmit()
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !saving) onClose()
      }}
      title={playbook ? 'Edit sales playbook' : 'Create sales playbook'}
      description="Give the team a clear conversation guide for a division, sales stage, and customer profile."
      size="xl"
      fitContent
      compactOnMobile
      dismissDisabled={saving}
      footer={
        <CreationFlowActions>
          <Button variant="outline" disabled={saving} onClick={onClose}>
            Cancel
          </Button>
          {step === 1 ? (
            <Button
              variant="outline"
              disabled={saving}
              onClick={() => {
                setValidation('')
                setValidationField(null)
                setStep(0)
              }}
            >
              Back
            </Button>
          ) : null}
          <Button
            type="submit"
            form="playbook-editor-form"
            isLoading={saving}
            leadingIcon={step === 0 ? <Plus className="size-4" aria-hidden="true" /> : undefined}
          >
            {step === 0 ? 'Continue' : playbook ? 'Save changes' : 'Create playbook'}
          </Button>
        </CreationFlowActions>
      }
    >
      <form id="playbook-editor-form" noValidate onSubmit={submit} className="space-y-4">
        <CreationFlowStepper
          steps={PLAYBOOK_EDITOR_STEPS}
          currentStep={step}
          maxSelectableStep={step}
          onStepSelect={(next) => {
            if (next <= step) {
              setValidation('')
              setValidationField(null)
              setStep(next)
            }
          }}
          ariaLabel="Sales playbook setup"
          variant="horizontal"
          eyebrow="Sales playbook"
          hideDetailBelow480
        />
        {step === 0 ? (
          <FormSection className="space-y-4">
            <div className="grid grid-cols-2 gap-4 max-[359px]:grid-cols-1">
              <form.Field name="title">
                {(field) => (
                  <FormControl
                    id="playbook-title"
                    label="Playbook title"
                    required
                    error={validationField === 'title' ? validation : undefined}
                  >
                    <TextInput
                      value={field.state.value}
                      maxLength={255}
                      onBlur={field.handleBlur}
                      onChange={(event) => {
                        field.handleChange(event.target.value)
                        if (validationField === 'title') {
                          setValidation('')
                          setValidationField(null)
                        }
                      }}
                      placeholder="e.g. Property discovery conversation"
                    />
                  </FormControl>
                )}
              </form.Field>
              <form.Field name="status">
                {(field) => (
                  <FormControl id="playbook-status" label="Status">
                    <DropdownSelect
                      value={field.state.value}
                      options={PLAYBOOK_STATUSES.filter((item) => item.value !== 'archived')}
                      onChange={(value) => field.handleChange(value as 'draft' | 'active')}
                    />
                  </FormControl>
                )}
              </form.Field>
              <form.Field name="division">
                {(field) => (
                  <FormControl id="playbook-division" label="Division" required>
                    <DropdownSelect
                      value={field.state.value}
                      options={[...PLAYBOOK_DIVISIONS]}
                      onChange={field.handleChange}
                    />
                  </FormControl>
                )}
              </form.Field>
              <form.Field name="stage">
                {(field) => (
                  <FormControl id="playbook-stage" label="Sales stage" required>
                    <DropdownSelect
                      value={field.state.value}
                      options={[...PLAYBOOK_STAGES]}
                      onChange={field.handleChange}
                    />
                  </FormControl>
                )}
              </form.Field>
              <form.Field name="persona">
                {(field) => (
                  <FormControl id="playbook-persona" label="Customer profile" required>
                    <DropdownSelect
                      value={field.state.value}
                      options={[...PLAYBOOK_PERSONAS]}
                      onChange={field.handleChange}
                    />
                  </FormControl>
                )}
              </form.Field>
            </div>
          </FormSection>
        ) : (
          <FormSection className="space-y-4">
            {error ? (
              <Alert tone="danger" role="alert" title="Playbook could not be saved">
                {error} Your entries are still here.
              </Alert>
            ) : null}
            <form.Field name="objective">
              {(field) => (
                <FormControl
                  id="playbook-objective"
                  label="Objective"
                  required
                  error={validationField === 'objective' ? validation : undefined}
                >
                  <TextInput
                    value={field.state.value}
                    onBlur={field.handleBlur}
                    onChange={(event) => {
                      field.handleChange(event.target.value)
                      if (validationField === 'objective') {
                        setValidation('')
                        setValidationField(null)
                      }
                    }}
                    placeholder="What should the conversation establish?"
                  />
                </FormControl>
              )}
            </form.Field>
            <form.Field name="opening_script">
              {(field) => (
                <FormControl id="playbook-opening" label="Opening script">
                  <TextArea
                    rows={3}
                    value={field.state.value}
                    onBlur={field.handleBlur}
                    onChange={(event) => field.handleChange(event.target.value)}
                    placeholder="Suggested opening language"
                  />
                </FormControl>
              )}
            </form.Field>
            <form.Field name="questions">
              {(field) => (
                <FormControl
                  id="playbook-questions"
                  label="Discovery questions"
                  description="One question per line; blank lines are ignored."
                >
                  <TextArea
                    rows={4}
                    value={field.state.value.join('\n')}
                    onBlur={field.handleBlur}
                    onChange={(event) =>
                      field.handleChange(
                        event.target.value
                          .split('\n')
                          .map((line) => line.trim())
                          .filter(Boolean),
                      )
                    }
                    placeholder={
                      'What outcome are you working toward?\nWhat timeline are you considering?'
                    }
                  />
                </FormControl>
              )}
            </form.Field>
            <div className="grid grid-cols-2 gap-4 max-[359px]:grid-cols-1">
              <form.Field name="proof_to_use">
                {(field) => (
                  <FormControl id="playbook-proof" label="Proof to use">
                    <TextArea
                      rows={3}
                      value={field.state.value}
                      onBlur={field.handleBlur}
                      onChange={(event) => field.handleChange(event.target.value)}
                    />
                  </FormControl>
                )}
              </form.Field>
              <form.Field name="primary_cta">
                {(field) => (
                  <FormControl id="playbook-cta" label="Primary next step">
                    <TextArea
                      rows={3}
                      value={field.state.value}
                      onBlur={field.handleBlur}
                      onChange={(event) => field.handleChange(event.target.value)}
                    />
                  </FormControl>
                )}
              </form.Field>
            </div>
            <form.Field name="exit_criteria">
              {(field) => (
                <FormControl id="playbook-exit" label="Exit criteria">
                  <TextArea
                    rows={2}
                    value={field.state.value}
                    onBlur={field.handleBlur}
                    onChange={(event) => field.handleChange(event.target.value)}
                    placeholder="What indicates the conversation is ready to move forward?"
                  />
                </FormControl>
              )}
            </form.Field>
          </FormSection>
        )}
      </form>
    </Dialog>
  )
}

function ObjectionDialog({
  saving,
  error,
  onClose,
  onSave,
}: {
  saving: boolean
  error: string
  onClose: () => void
  onSave: (input: { objection: string; response: string }) => Promise<void>
}) {
  const [validation, setValidation] = useState<Record<string, string>>({})
  const form = useForm({
    defaultValues: { objection: '', response: '' },
    onSubmit: async ({ value }) => {
      const errors: Record<string, string> = {}
      if (!value.objection.trim()) errors.objection = 'Enter the customer objection.'
      if (!value.response.trim()) errors.response = 'Enter the approved response.'
      if (Object.keys(errors).length) return setValidation(errors)
      setValidation({})
      await onSave({ objection: value.objection.trim(), response: value.response.trim() })
    },
  })
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !saving) onClose()
      }}
      title="Add an objection response"
      description="Record a clear response the team can use in this conversation."
      size="md"
      fitContent
      compactOnMobile
      dismissDisabled={saving}
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" form="playbook-objection-form" isLoading={saving}>
            Save response
          </Button>
        </>
      }
    >
      <form
        id="playbook-objection-form"
        noValidate
        onSubmit={(event) => {
          event.preventDefault()
          void form.handleSubmit()
        }}
        className="space-y-4"
      >
        {error ? (
          <Alert tone="danger" role="alert" title="Response was not saved">
            {error} Your entries are still here.
          </Alert>
        ) : null}
        <FormSection className="space-y-4">
          <form.Field name="objection">
            {(field) => (
              <FormControl
                id="playbook-objection"
                label="Customer objection"
                required
                error={validation.objection}
              >
                <TextInput
                  value={field.state.value}
                  maxLength={255}
                  onBlur={field.handleBlur}
                  onChange={(event) => {
                    field.handleChange(event.target.value)
                    if (validation.objection)
                      setValidation((current) => ({ ...current, objection: '' }))
                  }}
                  placeholder="e.g. I need more time to decide"
                />
              </FormControl>
            )}
          </form.Field>
          <form.Field name="response">
            {(field) => (
              <FormControl
                id="playbook-response"
                label="Suggested response"
                required
                error={validation.response}
              >
                <TextArea
                  value={field.state.value}
                  rows={4}
                  onBlur={field.handleBlur}
                  onChange={(event) => {
                    field.handleChange(event.target.value)
                    if (validation.response)
                      setValidation((current) => ({ ...current, response: '' }))
                  }}
                />
              </FormControl>
            )}
          </form.Field>
        </FormSection>
      </form>
    </Dialog>
  )
}

export function MarketingPlaybooksPage() {
  const search = useSearch({ from: '/_protected/marketing/playbooks' }) as MarketingPlaybooksSearch
  const navigate = useNavigate()
  const sessionQuery = useQuery(authSessionQueryOptions())
  const session = sessionQuery.data
  const userId = session?.user.id ?? 0
  const employeeId = session?.employee.employee_id ?? ''
  const canView = Boolean(
    session && hasPermission(session.permissions, 'revenue_execution', 'view'),
  )
  const canCreate = Boolean(
    session && hasPermission(session.permissions, 'revenue_execution', 'create'),
  )
  const canUpdate = Boolean(
    session && hasPermission(session.permissions, 'revenue_execution', 'update'),
  )
  const client = useQueryClient()
  const toast = useToast()
  const filters = {
    search: search.q,
    division: search.division,
    stage: search.stage,
    persona: search.persona,
    status: search.status,
  }
  const listQuery = useQuery({
    ...playbookQueries.list(userId, employeeId, filters),
    enabled: canView,
  })
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [detailOpen, setDetailOpen] = useState(false)
  const [editorOpen, setEditorOpen] = useState(false)
  const [editorPlaybookId, setEditorPlaybookId] = useState<number | null>(null)
  const [objectionOpen, setObjectionOpen] = useState(false)
  const [archiveOpen, setArchiveOpen] = useState(false)
  const [draftQuery, setDraftQuery] = useState(search.q)
  const [formError, setFormError] = useState('')
  const playbooks = listQuery.data?.playbooks ?? []
  const activeId = selectedId ?? playbooks[0]?.id ?? null
  const detailQuery = useQuery({
    ...playbookQueries.detail(userId, employeeId, activeId ?? 0),
    enabled: canView && activeId != null,
  })
  const current = detailQuery.data
  const allCount = listQuery.data?.count ?? 0
  const activeCount = playbooks.filter((item) => item.status === 'active').length

  function updateSearch(partial: Partial<MarketingPlaybooksSearch>) {
    void navigate({
      to: '/marketing/playbooks',
      search: (previous: MarketingPlaybooksSearch) => ({ ...previous, ...partial }),
    })
  }
  async function refreshLists() {
    await client.invalidateQueries({ queryKey: playbookKeys.lists(userId, employeeId) })
  }
  const saveMutation = useMutation({
    mutationFn: ({ id, draft }: { id?: number; draft: SalesPlaybookDraft }) =>
      id ? playbooksApi.update(id, draft) : playbooksApi.create(draft),
    onSuccess: async (saved) => {
      await refreshLists()
      await client.invalidateQueries({
        queryKey: playbookKeys.detail(userId, employeeId, saved.id),
      })
      setSelectedId(saved.id)
      setEditorOpen(false)
      setFormError('')
      toast.showToast({
        title: 'Sales playbook saved',
        description: `${saved.title} is saved.`,
        tone: 'success',
      })
    },
    onError: (error) => setFormError(presentError(error, 'form-submit').message),
  })
  const archiveMutation = useMutation({
    mutationFn: (id: number) => playbooksApi.archive(id),
    onSuccess: async () => {
      await refreshLists()
      setArchiveOpen(false)
      setSelectedId(null)
      toast.showToast({
        title: 'Playbook archived',
        description: 'The guide remains in the archive and is no longer active.',
        tone: 'success',
      })
    },
    onError: (error) => setFormError(presentError(error, 'form-submit').message),
  })
  const objectionMutation = useMutation({
    mutationFn: (input: { objection: string; response: string }) =>
      playbooksApi.createObjection(current!.id, input),
    onSuccess: async () => {
      await client.invalidateQueries({
        queryKey: playbookKeys.detail(userId, employeeId, current!.id),
      })
      setObjectionOpen(false)
      toast.showToast({
        title: 'Objection response saved',
        description: 'The conversation guide has been updated.',
        tone: 'success',
      })
    },
    onError: (error) => setFormError(presentError(error, 'form-submit').message),
  })
  const deactivateObjection = useMutation({
    mutationFn: (objectionId: number) => playbooksApi.deactivateObjection(objectionId),
    onSuccess: async () => {
      if (current)
        await client.invalidateQueries({
          queryKey: playbookKeys.detail(userId, employeeId, current.id),
        })
    },
    onError: (error) => setFormError(presentError(error, 'form-submit').message),
  })

  if (!sessionQuery.isPending && !canView) {
    return (
      <PageLayout
        title="Sales playbooks"
        leading={<BookOpen className="text-nav-area-marketing size-5" aria-hidden="true" />}
      >
        <Card>
          <EmptyState
            title="Playbook access required"
            description="Your account does not have permission to view sales playbooks."
          />
        </Card>
      </PageLayout>
    )
  }

  return (
    <PageLayout
      title="Sales playbooks"
      actionsInline
      leading={<BookOpen className="text-nav-area-marketing size-5" aria-hidden="true" />}
      actions={
        canCreate ? (
          <Button
            aria-label="Create playbook"
            onClick={() => {
              setFormError('')
              setEditorPlaybookId(null)
              setEditorOpen(true)
            }}
            className="max-[480px]:min-h-9 max-[480px]:px-3 max-[361px]:size-9 max-[361px]:px-0"
          >
            <Plus className="size-4" aria-hidden="true" />
            <span className="max-[480px]:hidden">New playbook</span>
            <span aria-hidden="true" className="hidden min-[361px]:max-[480px]:inline">
              New
            </span>
          </Button>
        ) : null
      }
    >
      <div className="space-y-5">
        {formError && !editorOpen && !objectionOpen && !archiveOpen ? (
          <Alert tone="danger" role="status" title="Action needs attention">
            {formError}
          </Alert>
        ) : null}
        <Card className="space-y-4">
          <div className="desktop:grid-cols-4 grid grid-cols-2 gap-3 max-[359px]:grid-cols-1">
            <FormControl
              id="playbooks-search"
              label="Search playbooks"
              className="desktop:col-span-1 col-span-full"
            >
              <div className="relative">
                <Search
                  className="text-text-muted pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2"
                  aria-hidden="true"
                />
                <TextInput
                  className="pl-9"
                  value={draftQuery}
                  onChange={(event) => {
                    setDraftQuery(event.target.value)
                    if (!event.target.value) updateSearch({ q: '' })
                  }}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') updateSearch({ q: draftQuery.trim() })
                  }}
                  placeholder="Title, objective, or script"
                />
              </div>
            </FormControl>
            <FormControl id="playbooks-division" label="Division">
              <DropdownSelect
                value={search.division}
                options={[{ value: 'all', label: 'All divisions' }, ...PLAYBOOK_DIVISIONS]}
                onChange={(value) =>
                  updateSearch({ division: value as MarketingPlaybooksSearch['division'] })
                }
              />
            </FormControl>
            <FormControl id="playbooks-stage" label="Sales stage">
              <DropdownSelect
                value={search.stage}
                options={[{ value: 'all', label: 'All stages' }, ...PLAYBOOK_STAGES]}
                onChange={(value) =>
                  updateSearch({ stage: value as MarketingPlaybooksSearch['stage'] })
                }
              />
            </FormControl>
            <FormControl id="playbooks-persona" label="Customer profile">
              <DropdownSelect
                value={search.persona}
                options={[{ value: 'all', label: 'All profiles' }, ...PLAYBOOK_PERSONAS]}
                onChange={(value) =>
                  updateSearch({ persona: value as MarketingPlaybooksSearch['persona'] })
                }
              />
            </FormControl>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <MarketingStatusChip tone="neutral">{allCount} matching</MarketingStatusChip>
            <MarketingStatusChip tone="success">{activeCount} active in view</MarketingStatusChip>
            <DropdownSelect
              className="w-full min-[360px]:w-48"
              value={search.status}
              options={[{ value: 'all', label: 'All statuses' }, ...PLAYBOOK_STATUSES]}
              onChange={(value) =>
                updateSearch({ status: value as MarketingPlaybooksSearch['status'] })
              }
              aria-label="Filter by playbook status"
            />
            <Button
              variant="outline"
              size="sm"
              leadingIcon={<Search className="size-4" aria-hidden="true" />}
              onClick={() => updateSearch({ q: draftQuery.trim() })}
            >
              Search
            </Button>
            {search.q ||
            search.division !== 'all' ||
            search.stage !== 'all' ||
            search.persona !== 'all' ||
            search.status !== 'all' ? (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setDraftQuery('')
                  updateSearch({
                    q: '',
                    division: 'all',
                    stage: 'all',
                    persona: 'all',
                    status: 'all',
                  })
                }}
              >
                Clear filters
              </Button>
            ) : null}
          </div>
        </Card>

        {listQuery.isError && !listQuery.data ? (
          <RetryError
            title="Sales playbooks could not load"
            message={listQuery.error.message}
            onRetry={() => void listQuery.refetch()}
          />
        ) : null}
        {listQuery.isError && listQuery.data ? (
          <RetryError
            compact
            title="Playbook refresh failed"
            message="Showing the last loaded guides."
            onRetry={() => void listQuery.refetch()}
          />
        ) : null}
        {listQuery.isPending ? (
          <div className="desktop:grid-cols-[minmax(17rem,.85fr)_minmax(0,1.6fr)] grid gap-4">
            <Skeleton className="h-80" />
            <Skeleton className="h-[34rem]" />
          </div>
        ) : playbooks.length === 0 ? (
          <Card>
            <EmptyState
              title={
                search.q ||
                search.status !== 'all' ||
                search.division !== 'all' ||
                search.stage !== 'all' ||
                search.persona !== 'all'
                  ? 'No playbooks match these filters'
                  : 'No sales playbooks yet'
              }
              description={
                canCreate
                  ? 'Create the first conversation guide for a sales stage and customer profile.'
                  : 'No sales playbooks are available in your permitted scope.'
              }
              action={
                canCreate ? (
                  <Button
                    onClick={() => {
                      setFormError('')
                      setEditorPlaybookId(null)
                      setEditorOpen(true)
                    }}
                    leadingIcon={<Plus className="size-4" aria-hidden="true" />}
                  >
                    Create playbook
                  </Button>
                ) : undefined
              }
            />
          </Card>
        ) : (
          <div className="grid min-w-0 gap-4">
            <Card className="min-w-0 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-h3 text-text-primary font-semibold">Conversation guides</h2>
                <span className="text-caption text-text-muted">{playbooks.length}</span>
              </div>
              <div className="max-h-[65vh] space-y-2 overflow-y-auto pr-1">
                {playbooks.map((item) => (
                  <article
                    key={item.id}
                    className={`rounded-control w-full border p-3 transition-colors ${activeId === item.id ? 'border-primary/35 bg-primary-subtle/45' : 'border-border-subtle bg-surface'}`}
                  >
                    <span className="flex min-w-0 items-start justify-between gap-2">
                      <span className="text-body-sm text-text-primary min-w-0 font-semibold break-words">
                        {item.title}
                      </span>
                      <MarketingStatusChip tone={statusTone(item.status)}>
                        {item.status}
                      </MarketingStatusChip>
                    </span>
                    <span className="text-caption text-text-secondary mt-2 block">
                      {item.division_display} · {item.stage_display}
                    </span>
                    <span className="text-caption text-text-muted mt-1 block">
                      {item.persona_display}
                      {item.branch_name ? ` · ${item.branch_name}` : ' · Company guide'}
                    </span>
                    <span className="border-border-subtle mt-3 flex justify-end border-t pt-3">
                      <Button
                        variant="outline"
                        size="sm"
                        aria-label={`View ${item.title}`}
                        onClick={() => {
                          setSelectedId(item.id)
                          setFormError('')
                          setDetailOpen(true)
                        }}
                      >
                        View guide
                      </Button>
                    </span>
                  </article>
                ))}
              </div>
            </Card>
            <Dialog
              open={detailOpen}
              onOpenChange={setDetailOpen}
              title="Sales playbook details"
              description="Review the conversation guide, supporting proof, and recommended next steps."
              size="xl"
              bodyClassName="space-y-5"
            >
              <div className="min-w-0 space-y-5">
                {detailQuery.isPending ? (
                  <Skeleton className="h-64" />
                ) : detailQuery.isError ? (
                  <RetryError
                    title="This playbook could not load"
                    message={detailQuery.error.message}
                    onRetry={() => void detailQuery.refetch()}
                  />
                ) : current ? (
                  <>
                    <div className="border-border-subtle flex flex-wrap items-start justify-between gap-3 border-b pb-4">
                      <div className="min-w-0">
                        <p className="text-overline text-primary font-semibold">
                          {current.division_display} · {current.stage_display}
                        </p>
                        <h2 className="text-h2 text-text-primary mt-1 font-semibold break-words">
                          {current.title}
                        </h2>
                        <p className="text-body-sm text-text-secondary mt-1">
                          {current.persona_display}
                          {current.branch_name ? ` · ${current.branch_name}` : ' · Company guide'}
                        </p>
                      </div>
                      <MarketingStatusChip tone={statusTone(current.status)}>
                        {current.status}
                      </MarketingStatusChip>
                      <div className="tablet:w-auto flex w-full flex-wrap gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          leadingIcon={<Clipboard className="size-4" aria-hidden="true" />}
                          onClick={async () => {
                            const text = [
                              current.title,
                              current.objective,
                              current.opening_script,
                              ...current.questions,
                              current.proof_to_use,
                              current.primary_cta,
                              current.exit_criteria,
                            ]
                              .filter(Boolean)
                              .join('\n\n')
                            try {
                              if (!navigator.clipboard?.writeText) {
                                throw new Error('Clipboard access is unavailable.')
                              }
                              await navigator.clipboard.writeText(text)
                              toast.showToast({
                                title: 'Guide copied',
                                description: 'The current conversation guide is on your clipboard.',
                                tone: 'success',
                              })
                            } catch {
                              toast.showToast({
                                title: 'Could not copy guide',
                                description:
                                  'Clipboard access was blocked. Check browser permissions and try again.',
                                tone: 'danger',
                              })
                            }
                          }}
                        >
                          Copy guide
                        </Button>
                        {canUpdate ? (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              setFormError('')
                              setEditorPlaybookId(current.id)
                              setEditorOpen(true)
                            }}
                          >
                            Edit
                          </Button>
                        ) : null}
                        {canUpdate && current.status !== 'archived' ? (
                          <Button
                            variant="outline"
                            size="sm"
                            leadingIcon={<Archive className="size-4" aria-hidden="true" />}
                            onClick={() => {
                              setFormError('')
                              setArchiveOpen(true)
                            }}
                          >
                            Archive
                          </Button>
                        ) : null}
                      </div>
                    </div>
                    {formError ? (
                      <Alert tone="danger" role="status" title="Action needs attention">
                        {formError}
                      </Alert>
                    ) : null}
                    <div className="grid grid-cols-2 gap-3 max-[599px]:grid-cols-1">
                      <section className="rounded-control border-border-subtle bg-surface-muted/35 col-span-full min-w-0 space-y-2 border p-4">
                        <p className="text-overline text-primary font-semibold">Purpose</p>
                        <h3 className="text-h3 text-text-primary font-semibold">Objective</h3>
                        <p className="text-body-sm text-text-secondary whitespace-pre-wrap">
                          {current.objective || 'No objective recorded.'}
                        </p>
                      </section>
                      <section className="rounded-control border-border-subtle min-w-0 space-y-2 border p-4">
                        <h3 className="text-label text-text-primary font-semibold">
                          Opening script
                        </h3>
                        <p className="text-body-sm text-text-secondary whitespace-pre-wrap">
                          {current.opening_script || 'No opening script recorded.'}
                        </p>
                      </section>
                      <section className="rounded-control border-border-subtle min-w-0 space-y-2 border p-4">
                        <h3 className="text-label text-text-primary font-semibold">
                          Discovery questions
                        </h3>
                        {current.questions.length ? (
                          <ol className="space-y-2">
                            {current.questions.map((question, index) => (
                              <li key={`${index}-${question}`} className="flex min-w-0 gap-2.5">
                                <span className="bg-primary-subtle text-primary text-caption flex size-6 shrink-0 items-center justify-center rounded-full font-semibold">
                                  {index + 1}
                                </span>
                                <span className="text-body-sm text-text-primary min-w-0 break-words">
                                  {question}
                                </span>
                              </li>
                            ))}
                          </ol>
                        ) : (
                          <p className="text-body-sm text-text-muted">
                            No discovery questions recorded.
                          </p>
                        )}
                      </section>
                      <section className="rounded-control border-border-subtle min-w-0 space-y-2 border p-4">
                        <h3 className="text-label text-text-primary font-semibold">Proof to use</h3>
                        <p className="text-body-sm text-text-secondary whitespace-pre-wrap">
                          {current.proof_to_use || 'No proof guidance recorded.'}
                        </p>
                      </section>
                      <section className="rounded-control border-border-subtle min-w-0 space-y-2 border p-4">
                        <h3 className="text-label text-text-primary font-semibold">
                          Primary next step
                        </h3>
                        <p className="text-body-sm text-text-secondary whitespace-pre-wrap">
                          {current.primary_cta || 'No next step recorded.'}
                        </p>
                      </section>
                      <section className="rounded-control border-border-subtle bg-surface-muted/35 col-span-full min-w-0 space-y-2 border p-4">
                        <h3 className="text-label text-text-primary font-semibold">
                          Exit criteria
                        </h3>
                        <p className="text-body-sm text-text-secondary whitespace-pre-wrap">
                          {current.exit_criteria || 'No exit criteria recorded.'}
                        </p>
                      </section>
                    </div>
                    <section className="border-border-subtle space-y-3 border-t pt-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <h3 className="text-h3 text-text-primary font-semibold">
                            Common objections
                          </h3>
                          <p className="text-caption text-text-muted mt-1">
                            Suggested responses linked to this conversation guide.
                          </p>
                        </div>
                        {canCreate ? (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              setFormError('')
                              setObjectionOpen(true)
                            }}
                            leadingIcon={<Plus className="size-4" aria-hidden="true" />}
                          >
                            Add response
                          </Button>
                        ) : null}
                      </div>
                      {current.objections?.length ? (
                        <div className="space-y-2">
                          {current.objections.map((item) => (
                            <div
                              key={item.id}
                              className="rounded-control border-border-subtle bg-surface-muted/35 flex min-w-0 items-start justify-between gap-3 border p-3"
                            >
                              <div className="min-w-0">
                                <p className="text-body-sm text-text-primary font-semibold">
                                  {item.objection}
                                </p>
                                <p className="text-body-sm text-text-secondary mt-1 whitespace-pre-wrap">
                                  {item.response}
                                </p>
                              </div>
                              {canUpdate ? (
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => deactivateObjection.mutate(item.id)}
                                  isLoading={deactivateObjection.isPending}
                                >
                                  Remove
                                </Button>
                              ) : null}
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className="text-body-sm text-text-muted">
                          No objection responses have been added.
                        </p>
                      )}
                    </section>
                  </>
                ) : null}
              </div>
            </Dialog>
          </div>
        )}
      </div>

      {editorOpen ? (
        <PlaybookEditor
          playbook={editorPlaybookId === current?.id ? current : undefined}
          saving={saveMutation.isPending}
          error={formError}
          onClose={() => {
            setEditorOpen(false)
            setEditorPlaybookId(null)
            setFormError('')
          }}
          onSave={async (draft) => {
            await saveMutation
              .mutateAsync({ id: editorPlaybookId ?? undefined, draft })
              .then(() => undefined)
              .catch(() => undefined)
          }}
        />
      ) : null}
      {objectionOpen && current ? (
        <ObjectionDialog
          saving={objectionMutation.isPending}
          error={formError}
          onClose={() => {
            setObjectionOpen(false)
            setFormError('')
          }}
          onSave={async (input) => {
            await objectionMutation
              .mutateAsync(input)
              .then(() => undefined)
              .catch(() => undefined)
          }}
        />
      ) : null}
      {archiveOpen && current ? (
        <Dialog
          open
          onOpenChange={(open) => {
            if (!open && !archiveMutation.isPending) setArchiveOpen(false)
          }}
          title="Archive this playbook?"
          description="The guide will stay available in the archived list and will no longer be offered as the active guide."
          size="sm"
          fitContent
          compactOnMobile
          dismissDisabled={archiveMutation.isPending}
          footer={
            <>
              <Button variant="outline" onClick={() => setArchiveOpen(false)}>
                Cancel
              </Button>
              <Button
                variant="danger"
                isLoading={archiveMutation.isPending}
                onClick={() => archiveMutation.mutate(current.id)}
              >
                Archive playbook
              </Button>
            </>
          }
        >
          <p className="text-body-sm text-text-secondary">{current.title}</p>
          {formError ? (
            <Alert tone="danger" role="alert" title="Playbook was not archived">
              {formError}
            </Alert>
          ) : null}
        </Dialog>
      ) : null}
    </PageLayout>
  )
}
