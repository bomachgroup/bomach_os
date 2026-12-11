import { Children, useState, type FormEvent, type ReactNode } from 'react'
import { useForm } from '@tanstack/react-form'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { ArrowRightLeft, Check, Clock3, Search, UserRound } from 'lucide-react'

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
import { handoffKeys, handoffQueries } from '../features/handoffs/handoffs.queries'
import { HANDOFF_STATUSES, handoffsApi, type LeadHandoff } from '../features/handoffs/handoffs.api'
import type { MarketingHandoffSearch } from '../features/handoffs/handoffs.search'

const PAGE_SIZE = 20
const CREATE_STEPS = [
  {
    id: 'lead',
    label: 'Select lead',
    compactLabel: 'Lead',
    title: 'Select the lead',
    detail: 'Choose the customer record being handed over.',
  },
  {
    id: 'owner',
    label: 'Assign owner',
    compactLabel: 'Owner',
    title: 'Assign and confirm',
    detail: 'Choose the receiving owner and capture the handoff context.',
  },
] as const

function statusTone(status: string): StatusTone {
  if (status === 'completed') return 'success'
  if (status === 'pending' || status === 'returned') return 'warning'
  if (status === 'cancelled') return 'neutral'
  return 'info'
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

function HandoffCreateDialog({
  userId,
  employeeId,
  saving,
  error,
  onClose,
  onCreate,
}: {
  userId: number
  employeeId: string
  saving: boolean
  error: string
  onClose: () => void
  onCreate: (input: { lead_id: number; owner_id: number; summary: string }) => Promise<void>
}) {
  const [step, setStep] = useState(0)
  const [leadSearch, setLeadSearch] = useState('')
  const [selectedLeadId, setSelectedLeadId] = useState(0)
  const [validation, setValidation] = useState('')
  const [validationField, setValidationField] = useState<'lead' | 'owner' | null>(null)
  const form = useForm({
    defaultValues: { lead_id: 0, owner_id: 0, summary: '' },
    onSubmit: async ({ value }) => {
      if (!value.lead_id) {
        setValidationField('lead')
        setValidation('Choose a lead to continue.')
        return
      }
      if (step === 0) {
        setValidation('')
        setValidationField(null)
        setStep(1)
        return
      }
      if (!value.owner_id) {
        setValidationField('owner')
        setValidation('Choose the receiving owner.')
        return
      }
      setValidation('')
      setValidationField(null)
      await onCreate({ ...value, summary: value.summary.trim() })
    },
  })
  const optionsQuery = useQuery({
    ...handoffQueries.options(userId, employeeId, leadSearch.trim(), selectedLeadId || null),
    enabled: true,
  })
  const leadOptions = [
    { value: '', label: optionsQuery.isPending ? 'Loading leads…' : 'Choose a lead' },
    ...(optionsQuery.data?.leads ?? []).map((lead) => ({
      value: String(lead.id),
      label: `${lead.name} · ${lead.division} · ${lead.status}`,
    })),
  ]
  const ownerOptions = [
    { value: '', label: optionsQuery.isPending ? 'Loading owners…' : 'Choose an owner' },
    ...(optionsQuery.data?.owners ?? []).map((owner) => ({
      value: String(owner.id),
      label: `${owner.name}${owner.designation ? ` · ${owner.designation}` : ''}${owner.branch_name ? ` · ${owner.branch_name}` : ''}`,
    })),
  ]
  const chosenLead = optionsQuery.data?.leads.find((lead) => lead.id === selectedLeadId)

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
      title="Create sales handoff"
      description="Transfer a customer to sales or allocation and record clear ownership and next steps."
      size="lg"
      fitContent
      compactOnMobile
      dismissDisabled={saving}
      footer={
        <CreationFlowActions>
          <Button variant="outline" disabled={saving} onClick={onClose}>
            Cancel
          </Button>
          {step > 0 ? (
            <Button
              variant="outline"
              disabled={saving}
              onClick={() => {
                setValidation('')
                setStep(0)
              }}
            >
              Back
            </Button>
          ) : null}
          <Button
            type="submit"
            form="handoff-create-form"
            isLoading={saving}
            leadingIcon={
              step === 0 ? undefined : <ArrowRightLeft className="size-4" aria-hidden="true" />
            }
          >
            {step === 0 ? 'Continue' : 'Create handoff'}
          </Button>
        </CreationFlowActions>
      }
    >
      <form id="handoff-create-form" noValidate onSubmit={submit} className="space-y-4">
        <CreationFlowStepper
          steps={CREATE_STEPS}
          currentStep={step}
          maxSelectableStep={step}
          onStepSelect={(next) => {
            if (next <= step) {
              setValidation('')
              setStep(next)
            }
          }}
          ariaLabel="Sales handoff setup"
          variant="horizontal"
          eyebrow="Handoff setup"
        />
        {step === 0 ? (
          <FormSection className="space-y-4">
            <FormControl
              id="handoff-lead-search"
              label="Find a lead"
              description="Search the current customer records by name, phone, or email."
            >
              <div className="relative">
                <Search
                  className="text-text-muted absolute top-1/2 left-3 size-4 -translate-y-1/2"
                  aria-hidden="true"
                />
                <TextInput
                  className="pl-9"
                  value={leadSearch}
                  onChange={(event) => setLeadSearch(event.target.value)}
                  placeholder="Name, phone, or email"
                />
              </div>
            </FormControl>
            {optionsQuery.isError ? (
              <RetryError
                compact
                title="Lead choices could not load"
                message={presentError(optionsQuery.error, 'form-submit').message}
                onRetry={() => void optionsQuery.refetch()}
              />
            ) : null}
            <form.Field name="lead_id">
              {(field) => (
                <FormControl
                  id="handoff-lead"
                  label="Lead"
                  required
                  error={validationField === 'lead' ? validation : undefined}
                >
                  <DropdownSelect
                    value={field.state.value ? String(field.state.value) : ''}
                    options={leadOptions}
                    disabled={optionsQuery.isPending || !optionsQuery.data?.leads.length}
                    onChange={(value) => {
                      const id = Number(value) || 0
                      field.handleChange(id)
                      setSelectedLeadId(id)
                      form.setFieldValue('owner_id', 0)
                      setValidation('')
                      setValidationField(null)
                    }}
                    aria-label="Select lead for handoff"
                  />
                </FormControl>
              )}
            </form.Field>
            {chosenLead ? (
              <div className="rounded-control bg-surface-muted p-3">
                <p className="text-body-sm text-text-primary font-semibold">{chosenLead.name}</p>
                <p className="text-caption text-text-secondary mt-1">
                  {chosenLead.division} · {chosenLead.status}
                  {chosenLead.branch_name ? ` · ${chosenLead.branch_name}` : ''}
                </p>
              </div>
            ) : null}
            {!optionsQuery.isPending && optionsQuery.data?.leads.length === 0 ? (
              <p className="text-body-sm text-text-muted">
                No eligible leads match this search. Try another name or clear the search.
              </p>
            ) : null}
          </FormSection>
        ) : (
          <FormSection className="space-y-4">
            {error ? (
              <Alert tone="danger" role="alert" title="Handoff could not be created">
                {error} Your entries are still here.
              </Alert>
            ) : null}
            {chosenLead ? (
              <div className="rounded-control bg-primary-subtle/40 border-primary/15 border p-3">
                <p className="text-caption text-primary font-semibold">LEAD</p>
                <p className="text-body-sm text-text-primary mt-1 font-semibold">
                  {chosenLead.name}
                </p>
                <p className="text-caption text-text-secondary mt-1">
                  {chosenLead.division}
                  {chosenLead.branch_name ? ` · ${chosenLead.branch_name}` : ''}
                </p>
              </div>
            ) : null}
            <form.Field name="owner_id">
              {(field) => (
                <FormControl
                  id="handoff-owner"
                  label="Receiving owner"
                  required
                  error={validationField === 'owner' ? validation : undefined}
                  description="Available owners are limited to this lead’s branch and your access."
                >
                  <DropdownSelect
                    value={field.state.value ? String(field.state.value) : ''}
                    options={ownerOptions}
                    disabled={optionsQuery.isPending || !optionsQuery.data?.owners.length}
                    onChange={(value) => {
                      field.handleChange(Number(value) || 0)
                      setValidation('')
                      setValidationField(null)
                    }}
                    aria-label="Select receiving owner"
                  />
                </FormControl>
              )}
            </form.Field>
            {optionsQuery.isError ? (
              <RetryError
                compact
                title="Owner choices could not load"
                message={presentError(optionsQuery.error, 'form-submit').message}
                onRetry={() => void optionsQuery.refetch()}
              />
            ) : null}
            {!optionsQuery.isPending && optionsQuery.data?.owners.length === 0 ? (
              <Alert tone="warning" title="No eligible owner found">
                This lead cannot be handed off until an active receiving owner is available in its
                permitted branch scope.
              </Alert>
            ) : null}
            <form.Field name="summary">
              {(field) => (
                <FormControl
                  id="handoff-summary"
                  label="Handoff context"
                  description="Summarize the customer’s requirements, agreed commitments, and any timing or delivery constraints."
                >
                  <TextArea
                    rows={4}
                    maxLength={4000}
                    value={field.state.value}
                    onBlur={field.handleBlur}
                    onChange={(event) => field.handleChange(event.target.value)}
                    placeholder="Summarize what the receiving owner needs to know."
                  />
                </FormControl>
              )}
            </form.Field>
            <p className="text-caption text-text-muted">
              The transfer includes a checklist and an audit trail for both teams.
            </p>
          </FormSection>
        )}
      </form>
    </Dialog>
  )
}

function HandoffDetailDialog({
  handoff,
  userId,
  employeeId,
  canUpdate,
  busy,
  error,
  onClose,
  onChecklist,
  onStatus,
  onEdit,
}: {
  handoff: LeadHandoff
  userId: number
  employeeId: string
  canUpdate: boolean
  busy: boolean
  error: string
  onClose: () => void
  onChecklist: (itemId: number, complete: boolean) => void
  onStatus: (status: string) => void
  onEdit: (input: { owner_id?: number | null; summary?: string }) => Promise<boolean>
}) {
  const [editOpen, setEditOpen] = useState(false)
  const actions: Record<string, Array<{ status: string; label: string }>> = {
    pending: [
      { status: 'accepted', label: 'Accept handoff' },
      { status: 'returned', label: 'Return to sales' },
      { status: 'cancelled', label: 'Cancel handoff' },
    ],
    accepted: [
      { status: 'in_progress', label: 'Start handoff' },
      { status: 'returned', label: 'Return to sales' },
      { status: 'cancelled', label: 'Cancel handoff' },
    ],
    in_progress: [
      { status: 'completed', label: 'Complete handoff' },
      { status: 'returned', label: 'Return to sales' },
      { status: 'cancelled', label: 'Cancel handoff' },
    ],
    returned: [
      { status: 'pending', label: 'Reopen handoff' },
      { status: 'cancelled', label: 'Cancel handoff' },
    ],
    completed: [],
    cancelled: [],
  }
  const completionBlocked = handoff.checklist_required_complete < handoff.checklist_required_total
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) onClose()
      }}
      title={handoff.lead_name}
      description="Sales and allocation handoff"
      size="lg"
      fitContent
      compactOnMobile
      dismissDisabled={busy}
    >
      <div className="space-y-5">
        {error && !editOpen ? (
          <Alert tone="danger" role="alert" title="Handoff update failed">
            {error} The handoff details remain available.
          </Alert>
        ) : null}
        <div className="rounded-control bg-surface-muted flex flex-wrap items-start justify-between gap-3 p-4">
          <div className="min-w-0">
            <p className="text-body-md text-text-primary font-semibold">{handoff.lead_name}</p>
            <p className="text-body-sm text-text-secondary mt-1">
              {handoff.lead_division} · {handoff.lead_status}
            </p>
            <p className="text-caption text-text-muted mt-1">
              {[handoff.lead_phone, handoff.lead_email, handoff.branch_name]
                .filter(Boolean)
                .join(' · ') || 'No additional contact details recorded'}
            </p>
          </div>
          <MarketingStatusChip tone={statusTone(handoff.status)}>
            {handoff.status_display}
          </MarketingStatusChip>
        </div>
        <div className="tablet:grid-cols-2 grid gap-3">
          <div className="rounded-control border-border-subtle border p-3">
            <p className="text-caption text-text-muted">Receiving owner</p>
            <p className="text-body-sm text-text-primary mt-1 font-medium">
              {handoff.owner_name || 'Unassigned'}
            </p>
          </div>
          <div className="rounded-control border-border-subtle border p-3">
            <p className="text-caption text-text-muted">Checklist progress</p>
            <p className="text-body-sm text-text-primary mt-1 font-medium">
              {handoff.checklist_required_complete} of {handoff.checklist_required_total} required
              complete
            </p>
          </div>
        </div>
        {canUpdate ? (
          <div className="flex justify-end">
            <Button variant="outline" size="sm" onClick={() => setEditOpen(true)}>
              Edit owner or context
            </Button>
          </div>
        ) : null}
        <section className="space-y-3">
          <div>
            <h3 className="text-h3 text-text-primary font-semibold">Handoff checklist</h3>
            <p className="text-caption text-text-muted mt-1">
              Required items must be complete before closure.
            </p>
          </div>
          <ul className="divide-border-subtle rounded-control border-border-subtle divide-y border">
            {handoff.checklist.map((item) => (
              <li key={item.id} className="flex min-w-0 items-start gap-3 p-3">
                <input
                  className="accent-primary mt-1 size-4 shrink-0"
                  type="checkbox"
                  checked={item.is_complete}
                  disabled={
                    !canUpdate || busy || ['completed', 'cancelled'].includes(handoff.status)
                  }
                  onChange={(event) => onChecklist(item.id, event.target.checked)}
                  aria-label={`${item.label}${item.is_required ? ' (required)' : ''}`}
                />
                <div className="min-w-0 flex-1">
                  <p
                    className={`text-body-sm ${item.is_complete ? 'text-text-muted line-through' : 'text-text-primary'}`}
                  >
                    {item.label}
                    {item.is_required ? (
                      <span className="text-danger ml-1" aria-label="required">
                        *
                      </span>
                    ) : null}
                  </p>
                  {item.is_complete ? (
                    <p className="text-caption text-text-muted mt-1">
                      Completed by {item.completed_by || 'team member'}
                      {item.completed_at
                        ? ` · ${new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(item.completed_at))}`
                        : ''}
                    </p>
                  ) : null}
                </div>
                {item.is_complete ? (
                  <Check className="text-success mt-0.5 size-4 shrink-0" aria-hidden="true" />
                ) : null}
              </li>
            ))}
          </ul>
        </section>
        <section className="space-y-2">
          <h3 className="text-h3 text-text-primary font-semibold">Handoff context</h3>
          <p className="rounded-control bg-surface-muted text-body-sm text-text-secondary min-h-12 p-3 whitespace-pre-wrap">
            {handoff.summary || 'No handoff context recorded.'}
          </p>
        </section>
        {canUpdate && actions[handoff.status].length > 0 ? (
          <section className="border-border-subtle space-y-2 border-t pt-4">
            <h3 className="text-h3 text-text-primary font-semibold">Next action</h3>
            {completionBlocked && handoff.status === 'in_progress' ? (
              <p className="text-caption text-text-muted">
                Complete all required checklist items to close this handoff.
              </p>
            ) : null}
            <div className="flex flex-wrap gap-2">
              {actions[handoff.status].map((action) => (
                <Button
                  key={action.status}
                  variant={
                    action.status === 'cancelled' || action.status === 'returned'
                      ? 'outline'
                      : 'primary'
                  }
                  size="sm"
                  disabled={busy || (action.status === 'completed' && completionBlocked)}
                  onClick={() => onStatus(action.status)}
                >
                  {action.label}
                </Button>
              ))}
            </div>
          </section>
        ) : null}
        <section className="border-border-subtle space-y-3 border-t pt-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-h3 text-text-primary font-semibold">Activity history</h3>
            <span className="text-caption text-text-muted">
              {handoff.history?.length ?? 0} events
            </span>
          </div>
          {handoff.history?.length ? (
            <ol className="space-y-3">
              {handoff.history.map((event) => (
                <li key={event.id} className="flex gap-3">
                  <span className="bg-primary-subtle text-primary flex size-8 shrink-0 items-center justify-center rounded-full">
                    <Clock3 className="size-4" aria-hidden="true" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-body-sm text-text-primary font-medium">
                      {event.description}
                    </p>
                    <p className="text-caption text-text-muted mt-1">
                      {event.actor} ·{' '}
                      {new Intl.DateTimeFormat(undefined, {
                        dateStyle: 'medium',
                        timeStyle: 'short',
                      }).format(new Date(event.created_at))}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          ) : (
            <p className="text-body-sm text-text-muted">No handoff history is recorded.</p>
          )}
        </section>
      </div>
      {editOpen ? (
        <HandoffEditDialog
          handoff={handoff}
          userId={userId}
          employeeId={employeeId}
          saving={busy}
          error={error}
          onClose={() => setEditOpen(false)}
          onSave={async (input) => {
            const saved = await onEdit(input)
            if (saved) setEditOpen(false)
            return saved
          }}
        />
      ) : null}
    </Dialog>
  )
}

function HandoffEditDialog({
  handoff,
  userId,
  employeeId,
  saving,
  error,
  onClose,
  onSave,
}: {
  handoff: LeadHandoff
  userId: number
  employeeId: string
  saving: boolean
  error: string
  onClose: () => void
  onSave: (input: { owner_id?: number | null; summary?: string }) => Promise<boolean>
}) {
  const [validation, setValidation] = useState('')
  const optionsQuery = useQuery(handoffQueries.options(userId, employeeId, '', handoff.lead_id))
  const form = useForm({
    defaultValues: {
      owner_id: handoff.owner_id ? String(handoff.owner_id) : '',
      summary: handoff.summary,
    },
    onSubmit: async ({ value }) => {
      if (!value.owner_id) return setValidation('Choose the receiving owner.')
      setValidation('')
      await onSave({ owner_id: Number(value.owner_id), summary: value.summary.trim() })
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
      title="Edit handoff details"
      description="Update the receiving owner or recorded context."
      size="md"
      fitContent
      compactOnMobile
      dismissDisabled={saving}
      footer={
        <>
          <Button variant="outline" disabled={saving} onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="handoff-edit-form" isLoading={saving}>
            Save changes
          </Button>
        </>
      }
    >
      <form id="handoff-edit-form" noValidate onSubmit={submit} className="space-y-4">
        {optionsQuery.isError ? (
          <RetryError
            compact
            title="Owner choices could not load"
            message={presentError(optionsQuery.error, 'form-submit').message}
            onRetry={() => void optionsQuery.refetch()}
          />
        ) : null}
        <FormSection className="space-y-4">
          {error ? (
            <Alert tone="danger" role="alert" title="Handoff details could not be saved">
              {error} Your entries are still here.
            </Alert>
          ) : null}
          <form.Field name="owner_id">
            {(field) => (
              <FormControl
                id="handoff-edit-owner"
                label="Receiving owner"
                required
                error={validation}
              >
                <DropdownSelect
                  value={field.state.value}
                  options={[
                    { value: '', label: 'Choose an owner' },
                    ...(optionsQuery.data?.owners ?? []).map((owner) => ({
                      value: String(owner.id),
                      label: `${owner.name}${owner.designation ? ` · ${owner.designation}` : ''}${owner.branch_name ? ` · ${owner.branch_name}` : ''}`,
                    })),
                  ]}
                  disabled={optionsQuery.isPending || !optionsQuery.data?.owners.length}
                  onChange={(value) => {
                    field.handleChange(value)
                    setValidation('')
                  }}
                />
              </FormControl>
            )}
          </form.Field>
          <form.Field name="summary">
            {(field) => (
              <FormControl id="handoff-edit-summary" label="Handoff context">
                <TextArea
                  rows={5}
                  maxLength={4000}
                  value={field.state.value}
                  onBlur={field.handleBlur}
                  onChange={(event) => field.handleChange(event.target.value)}
                />
              </FormControl>
            )}
          </form.Field>
        </FormSection>
      </form>
    </Dialog>
  )
}

function HandoffCard({ handoff, onOpen }: { handoff: LeadHandoff; onOpen: () => void }) {
  const percent = handoff.checklist_required_total
    ? Math.round((handoff.checklist_required_complete / handoff.checklist_required_total) * 100)
    : 0
  return (
    <button
      type="button"
      onClick={onOpen}
      className="focus-visible:shadow-focus-ring rounded-surface border-border-subtle bg-surface hover:border-primary/25 shadow-elevation-sm tablet:p-5 flex w-full min-w-0 flex-col gap-4 border p-4 text-left transition-colors focus-visible:outline-none"
    >
      <span className="flex min-w-0 items-start justify-between gap-3">
        <span className="min-w-0">
          <span className="text-body-md text-text-primary block font-semibold break-words">
            {handoff.lead_name}
          </span>
          <span className="text-body-sm text-text-secondary mt-1 block">
            {handoff.lead_division} · {handoff.lead_status}
          </span>
        </span>
        <MarketingStatusChip tone={statusTone(handoff.status)}>
          {handoff.status_display}
        </MarketingStatusChip>
      </span>
      <span className="tablet:grid-cols-[minmax(0,1fr)_minmax(10rem,.8fr)] grid min-w-0 gap-3">
        <span className="text-body-sm text-text-secondary flex min-w-0 items-center gap-2">
          <UserRound className="text-primary size-4 shrink-0" aria-hidden="true" />
          <span className="truncate">{handoff.owner_name || 'Unassigned owner'}</span>
          {handoff.branch_name ? (
            <span className="text-caption text-text-muted truncate">· {handoff.branch_name}</span>
          ) : null}
        </span>
        <span className="min-w-0">
          <span className="text-caption text-text-muted flex justify-between gap-2">
            <span>Required checklist</span>
            <span>
              {handoff.checklist_required_complete}/{handoff.checklist_required_total}
            </span>
          </span>
          <span className="bg-border-subtle mt-1.5 block h-1.5 overflow-hidden rounded-full">
            <span
              className="bg-primary block h-full rounded-full"
              style={{ width: `${percent}%` }}
            />
          </span>
        </span>
      </span>
      {handoff.summary ? (
        <span className="text-body-sm text-text-secondary line-clamp-2">{handoff.summary}</span>
      ) : (
        <span className="text-caption text-text-muted">No handoff context recorded.</span>
      )}
      <span className="text-caption text-text-muted border-border-subtle flex flex-wrap justify-between gap-2 border-t pt-3">
        <span>
          Updated{' '}
          {new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(
            new Date(handoff.updated_at),
          )}
        </span>
        <span>Lead contact {handoff.lead_phone || handoff.lead_email || 'not recorded'}</span>
      </span>
    </button>
  )
}

export function MarketingHandoffsPage() {
  const search = useSearch({ from: '/_protected/marketing/handoff' }) as MarketingHandoffSearch
  const navigate = useNavigate()
  const client = useQueryClient()
  const toast = useToast()
  const sessionQuery = useQuery(authSessionQueryOptions())
  const session = sessionQuery.data
  const userId = session?.user.id ?? 0
  const employeeId = session?.employee.employee_id ?? ''
  const canList = Boolean(session && hasPermission(session.permissions, 'leads', 'list'))
  const canCreate = Boolean(session && hasPermission(session.permissions, 'leads', 'create'))
  const canUpdate = Boolean(session && hasPermission(session.permissions, 'leads', 'update'))
  const [createOpen, setCreateOpen] = useState(false)
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [searchDraftState, setSearchDraftState] = useState({
    routeQuery: search.q,
    value: search.q,
  })
  const qDraft = searchDraftState.routeQuery === search.q ? searchDraftState.value : search.q
  const [actionError, setActionError] = useState('')
  const params = {
    search: search.q,
    status: search.status,
    limit: PAGE_SIZE,
    offset: (search.page - 1) * PAGE_SIZE,
  }
  const listQuery = useQuery({
    ...handoffQueries.list(userId, employeeId, params),
    enabled: canList,
  })
  const detailQuery = useQuery({
    ...handoffQueries.detail(userId, employeeId, selectedId ?? 0),
    enabled: canList && selectedId !== null,
  })
  const detail = detailQuery.data

  function updateSearch(partial: Partial<MarketingHandoffSearch>) {
    void navigate({
      to: '/marketing/handoff',
      search: (previous: MarketingHandoffSearch) => ({ ...previous, ...partial }),
    })
  }
  async function invalidateListsAndDetail(id?: number) {
    await client.invalidateQueries({ queryKey: handoffKeys.lists(userId, employeeId) })
    if (id) await client.invalidateQueries({ queryKey: handoffKeys.detail(userId, employeeId, id) })
  }
  const createMutation = useMutation({
    mutationFn: handoffsApi.create,
    onSuccess: async (created) => {
      await invalidateListsAndDetail()
      setCreateOpen(false)
      setSelectedId(created.id)
      toast.showToast({
        title: 'Handoff created',
        description: `${created.lead_name} is assigned to ${created.owner_name || 'the receiving owner'}.`,
        tone: 'success',
      })
    },
    onError: (error) => setActionError(presentError(error, 'form-submit').message),
  })
  const statusMutation = useMutation({
    mutationFn: ({ id, status }: { id: number; status: string }) =>
      handoffsApi.updateStatus(id, status),
    onSuccess: async (updated) => {
      await invalidateListsAndDetail(updated.id)
      setActionError('')
      toast.showToast({
        title: 'Handoff updated',
        description: `Status is now ${updated.status_display}.`,
        tone: 'success',
      })
    },
    onError: (error) => setActionError(presentError(error, 'form-submit').message),
  })
  const checklistMutation = useMutation({
    mutationFn: ({ id, itemId, complete }: { id: number; itemId: number; complete: boolean }) =>
      handoffsApi.updateChecklist(id, itemId, complete),
    onSuccess: async (_updated, variables) => {
      await invalidateListsAndDetail(variables.id)
      setActionError('')
    },
    onError: (error) => setActionError(presentError(error, 'form-submit').message),
  })
  const editMutation = useMutation({
    mutationFn: ({
      id,
      input,
    }: {
      id: number
      input: { owner_id?: number | null; summary?: string }
    }) => handoffsApi.update(id, input),
    onSuccess: async (updated) => {
      await invalidateListsAndDetail(updated.id)
      setActionError('')
      toast.showToast({
        title: 'Handoff details saved',
        description: `The owner and context for ${updated.lead_name} are up to date.`,
        tone: 'success',
      })
    },
    onError: (error) => setActionError(presentError(error, 'form-submit').message),
  })
  const rows = listQuery.data?.items ?? []
  const statusOptions = [{ value: 'all', label: 'All statuses' }, ...HANDOFF_STATUSES]
  const total = listQuery.data?.total ?? 0
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE))

  if (!sessionQuery.isPending && !canList)
    return (
      <PageLayout
        title="Sales & allocation handoff"
        leading={<ArrowRightLeft className="text-nav-area-marketing size-5" aria-hidden="true" />}
      >
        <Card>
          <EmptyState
            title="Handoff access required"
            description="Your account does not have permission to view handoffs in this scope."
          />
        </Card>
      </PageLayout>
    )

  return (
    <PageLayout
      title="Sales & allocation handoff"
      actionsInline
      leading={<ArrowRightLeft className="text-nav-area-marketing size-5" aria-hidden="true" />}
      actions={
        canCreate ? (
          <Button
            aria-label="Create handoff"
            onClick={() => {
              setActionError('')
              setCreateOpen(true)
            }}
            className="max-[480px]:min-h-9 max-[480px]:px-3 max-[361px]:size-9 max-[361px]:px-0"
          >
            <ArrowRightLeft className="size-4" aria-hidden="true" />
            <span className="max-[480px]:hidden">New handoff</span>
            <span aria-hidden="true" className="hidden min-[361px]:max-[480px]:inline">
              New
            </span>
          </Button>
        ) : null
      }
    >
      <div className="space-y-5">
        <Card className="space-y-4">
          <div className="tablet:grid-cols-[minmax(16rem,1.4fr)_minmax(13rem,1fr)] grid gap-4">
            <FormControl id="handoff-search" label="Search handoffs">
              <div className="relative">
                <Search
                  className="text-text-muted absolute top-1/2 left-3 size-4 -translate-y-1/2"
                  aria-hidden="true"
                />
                <TextInput
                  className="pl-9"
                  value={qDraft}
                  onChange={(event) => {
                    setSearchDraftState({ routeQuery: search.q, value: event.target.value })
                    if (!event.target.value) updateSearch({ q: '', page: 1 })
                  }}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') updateSearch({ q: qDraft.trim(), page: 1 })
                  }}
                  placeholder="Lead, contact, or owner"
                />
              </div>
            </FormControl>
            <FormControl id="handoff-status" label="Status">
              <DropdownSelect
                value={search.status}
                options={statusOptions}
                onChange={(value) =>
                  updateSearch({ status: value as MarketingHandoffSearch['status'], page: 1 })
                }
                aria-label="Filter handoffs by status"
              />
            </FormControl>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <MarketingStatusChip tone="info">{total} handoffs</MarketingStatusChip>
            {Object.entries(listQuery.data?.status_counts ?? {})
              .filter(([, count]) => count > 0)
              .map(([status, count]) => (
                <MarketingStatusChip key={status} tone={statusTone(status)}>
                  {HANDOFF_STATUSES.find((item) => item.value === status)?.label ?? status} ·{' '}
                  {count}
                </MarketingStatusChip>
              ))}
            <Button
              variant="outline"
              size="sm"
              leadingIcon={<Search className="size-4" aria-hidden="true" />}
              onClick={() => updateSearch({ q: qDraft.trim(), page: 1 })}
            >
              Search
            </Button>
            {search.q || search.status !== 'all' ? (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setSearchDraftState({ routeQuery: '', value: '' })
                  updateSearch({ q: '', status: 'all', page: 1 })
                }}
              >
                Clear filters
              </Button>
            ) : null}
          </div>
        </Card>
        {listQuery.isError && !listQuery.data ? (
          <RetryError
            title="Handoffs could not load"
            message={presentError(listQuery.error, 'page-load').message}
            onRetry={() => void listQuery.refetch()}
          />
        ) : null}
        {listQuery.isError && listQuery.data ? (
          <RetryError
            compact
            title="Handoff refresh failed"
            message="Showing the last loaded handoff queue."
            onRetry={() => void listQuery.refetch()}
          />
        ) : null}
        {listQuery.isPending ? (
          <div className="desktop:grid-cols-2 grid gap-3">
            {Array.from({ length: 4 }, (_, index) => (
              <Skeleton key={index} className="h-48" />
            ))}
          </div>
        ) : rows.length === 0 ? (
          <Card>
            <EmptyState
              title={
                search.q || search.status !== 'all'
                  ? 'No handoffs match these filters'
                  : 'No sales handoffs yet'
              }
              description={
                canCreate
                  ? 'Create a handoff when a lead is ready to move into sales or allocation delivery.'
                  : 'Handoffs will appear here when they are assigned in your permitted scope.'
              }
              action={
                canCreate ? (
                  <Button
                    onClick={() => setCreateOpen(true)}
                    leadingIcon={<ArrowRightLeft className="size-4" aria-hidden="true" />}
                  >
                    Create handoff
                  </Button>
                ) : undefined
              }
            />
          </Card>
        ) : (
          <div className="space-y-4">
            <div className="desktop:grid-cols-2 grid min-w-0 gap-3">
              {rows.map((handoff) => (
                <HandoffCard
                  key={handoff.id}
                  handoff={handoff}
                  onOpen={() => {
                    setActionError('')
                    setSelectedId(handoff.id)
                  }}
                />
              ))}
            </div>
            {pageCount > 1 ? (
              <div className="flex items-center justify-between gap-3">
                <p className="text-body-sm text-text-secondary">
                  Page {search.page} of {pageCount}
                </p>
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={search.page <= 1}
                    onClick={() => updateSearch({ page: search.page - 1 })}
                  >
                    Previous
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={search.page >= pageCount}
                    onClick={() => updateSearch({ page: search.page + 1 })}
                  >
                    Next
                  </Button>
                </div>
              </div>
            ) : null}
          </div>
        )}
      </div>
      {createOpen ? (
        <HandoffCreateDialog
          userId={userId}
          employeeId={employeeId}
          saving={createMutation.isPending}
          error={actionError}
          onClose={() => {
            setCreateOpen(false)
            setActionError('')
          }}
          onCreate={async (input) => {
            await createMutation.mutateAsync(input).catch(() => undefined)
          }}
        />
      ) : null}
      {selectedId !== null ? (
        detailQuery.isPending ? (
          <Dialog
            open
            onOpenChange={(open) => {
              if (!open) setSelectedId(null)
            }}
            title="Handoff details"
            description="Loading handoff details…"
            size="lg"
            fitContent
            compactOnMobile
          >
            <Skeleton className="h-80" />
          </Dialog>
        ) : detailQuery.isError || !detail ? (
          <Dialog
            open
            onOpenChange={(open) => {
              if (!open) setSelectedId(null)
            }}
            title="Handoff details"
            description="The selected handoff could not be loaded."
            size="md"
            fitContent
            compactOnMobile
          >
            <RetryError
              title="Handoff details unavailable"
              message={presentError(detailQuery.error, 'page-load').message}
              onRetry={() => void detailQuery.refetch()}
            />
          </Dialog>
        ) : (
          <HandoffDetailDialog
            handoff={detail}
            userId={userId}
            employeeId={employeeId}
            canUpdate={canUpdate}
            busy={statusMutation.isPending || checklistMutation.isPending || editMutation.isPending}
            error={actionError}
            onClose={() => {
              setSelectedId(null)
              setActionError('')
            }}
            onChecklist={(itemId, complete) =>
              checklistMutation.mutate({ id: detail.id, itemId, complete })
            }
            onStatus={(status) => statusMutation.mutate({ id: detail.id, status })}
            onEdit={async (input) =>
              await editMutation
                .mutateAsync({ id: detail.id, input })
                .then(() => true)
                .catch(() => false)
            }
          />
        )
      ) : null}
    </PageLayout>
  )
}
