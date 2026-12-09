import { useState, type FormEvent } from 'react'
import { useForm } from '@tanstack/react-form'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'
import { Clock3, UserPlus } from 'lucide-react'

import { authSessionQueryOptions, hasPermission } from '@/shared/auth/session'
import { presentError } from '@/shared/errors'
import { useToast } from '@/shared/feedback/use-toast'
import { Alert } from '@/shared/ui/alert'
import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'
import { DatePickerField } from '@/shared/ui/date-picker-field'
import { DropdownSelect } from '@/shared/ui/dropdown-select'
import { FormControl, TextArea, TextInput } from '@/shared/ui/form-control'
import { PageLayout } from '@/shared/ui/page-layout'
import { PageBackLinkContent, pageBackLinkClassName } from '@/shared/ui/page-back-link'
import { TimePickerField } from '@/shared/ui/time-picker-field'
import { FormSection } from '@/shared/ui/form-section'
import {
  LEAD_DIVISIONS,
  LEAD_SOURCES,
  type LeadCreateInput,
  type LeadDivision,
  type LeadSource,
} from '../features/leads/leads.api'
import { marketingLeadsApi } from '../features/leads/leads.api'
import { marketingLeadsQueryKeys, marketingLeadsQueries } from '../features/leads/leads.queries'
import { marketingPipelineQueryKeys } from '../features/pipeline/pipeline.queries'
import { marketingOverviewQueryKeys } from '../features/overview/overview.queries'
import { createLeadReturnContext } from '../features/leads/lead-navigation'
import { validateLeadDraft, type LeadDraft } from './new-lead.validation'
import { getAvailableLeadAssignees, leadRegistrationErrorMessage } from './new-lead.helpers'

const initialValues: LeadDraft = {
  fullName: '',
  phone: '',
  email: '',
  location: '',
  division: 'real_estate',
  source: 'other',
  campaignId: '',
  branchId: '',
  assignedToId: '',
  budgetRange: '',
  estimatedValue: '',
  notes: '',
  nextAction: '',
  followUpDate: '',
  followUpTime: '',
}

function localDateTime(date: string, time: string): string | null {
  if (!date || !time) return null
  const parsed = new Date(`${date}T${time}`)
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString()
}

export function MarketingNewLeadPage() {
  const navigate = useNavigate()
  const sessionQuery = useQuery(authSessionQueryOptions())
  const session = sessionQuery.data
  const userId = session?.user.id ?? 0
  const employeeId = session?.employee.employee_id ?? ''
  const canListCampaigns = Boolean(
    session && hasPermission(session.permissions, 'marketing_campaigns', 'list'),
  )
  const queryClient = useQueryClient()
  const toast = useToast()
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<keyof LeadDraft, string>>>({})
  const [formError, setFormError] = useState('')
  const routingQuery = useQuery({
    ...marketingLeadsQueries.routingOptions(userId, employeeId),
    enabled: canListCampaigns,
  })
  const campaignsQuery = useQuery({
    ...marketingLeadsQueries.campaigns(userId, employeeId),
    enabled: canListCampaigns,
  })
  const mutation = useMutation({
    mutationFn: (input: LeadCreateInput) => marketingLeadsApi.create(input),
    onSuccess: async (lead) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: marketingLeadsQueryKeys.all }),
        queryClient.invalidateQueries({ queryKey: marketingPipelineQueryKeys.all }),
        queryClient.invalidateQueries({ queryKey: marketingOverviewQueryKeys.all }),
      ])
      toast.showToast({
        title: 'Lead registered',
        description: `${lead.full_name} was added to the lead register.`,
        tone: 'success',
      })
      await navigate({
        to: '/marketing/leads-detail',
        search: {
          id: String(lead.id),
          returnTo: createLeadReturnContext('/marketing/lead-journal', {}),
        },
      })
    },
    onError: (error) =>
      setFormError(leadRegistrationErrorMessage(presentError(error, 'form-submit').message)),
  })
  const form = useForm({
    defaultValues: initialValues,
    onSubmit: async ({ value }) => {
      const errors = validateLeadDraft(value)
      setFieldErrors(errors)
      setFormError('')
      const firstError = Object.keys(errors)[0] as keyof LeadDraft | undefined
      if (firstError) {
        document.getElementById(`new-lead-${firstError}`)?.focus()
        return
      }
      const currentAssignees = getAvailableLeadAssignees(
        assignees,
        campaigns,
        value.campaignId,
        value.branchId,
      )
      if (
        value.assignedToId &&
        !currentAssignees.some((employee) => employee.id === Number(value.assignedToId))
      ) {
        setFormError(
          'The selected person is no longer available for this campaign or branch. Choose an available assignee, or leave the lead unassigned.',
        )
        return
      }
      const input: LeadCreateInput = {
        full_name: value.fullName.trim(),
        phone: value.phone.trim(),
        email: value.email.trim(),
        location: value.location.trim(),
        division: value.division,
        source: value.source,
        campaign_id: value.campaignId ? Number(value.campaignId) : null,
        branch_id: value.branchId ? Number(value.branchId) : null,
        assigned_to_id: value.assignedToId ? Number(value.assignedToId) : null,
        budget_range: value.budgetRange.trim(),
        estimated_value: value.estimatedValue ? Number(value.estimatedValue) : 0,
        notes: value.notes.trim(),
        next_action: value.nextAction.trim(),
        next_follow_up_at: localDateTime(value.followUpDate, value.followUpTime),
      }
      await mutation.mutateAsync(input).catch(() => undefined)
    },
  })

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setFormError('')
    void form.handleSubmit()
  }

  function clearError(key: keyof LeadDraft) {
    setFieldErrors((current) => ({ ...current, [key]: undefined }))
  }

  const assignees = routingQuery.data?.assignees ?? []
  const branches = routingQuery.data?.branches ?? []
  const campaigns = campaignsQuery.data?.items ?? []

  return (
    <PageLayout
      title="Register new lead"
      subtitle="Capture a prospect and set the next follow-up action."
      actionsInline
      leading={<UserPlus className="text-nav-area-marketing size-5" aria-hidden="true" />}
      backLink={
        <Link to="/marketing/lead-journal" className={pageBackLinkClassName}>
          <PageBackLinkContent>Lead 360 journal</PageBackLinkContent>
        </Link>
      }
    >
      <div className="mx-auto max-w-6xl space-y-5">
        <Card className="border-nav-area-marketing/20 bg-nav-area-marketing-soft/35 space-y-2">
          <h2 className="text-h2 text-text-primary font-semibold">Lead intake</h2>
          <p className="text-body-sm text-text-secondary">
            Capture the prospect’s details, connect a campaign if relevant, and record the agreed
            next action.
          </p>
        </Card>
        {routingQuery.isError || campaignsQuery.isError ? (
          <Alert tone="warning" title="Some optional choices are unavailable">
            You can still register the lead without a campaign, branch, or assignee. Retry the
            missing options later if needed.
          </Alert>
        ) : null}
        <form
          noValidate
          onSubmit={submit}
          className="wide:grid-cols-[minmax(0,1.55fr)_minmax(18rem,0.75fr)] grid min-w-0 gap-5"
        >
          <Card className="min-w-0 space-y-5">
            {formError ? (
              <Alert tone="danger" title="Lead was not registered" role="alert">
                {formError} Your entered details are still here.
              </Alert>
            ) : null}
            <FormSection className="tablet:grid-cols-2 grid gap-4">
              <form.Field name="fullName">
                {(field) => (
                  <FormControl
                    id="new-lead-fullName"
                    label="Full name"
                    required
                    error={fieldErrors.fullName}
                    className="tablet:col-span-2"
                  >
                    <TextInput
                      autoComplete="name"
                      maxLength={200}
                      value={field.state.value}
                      onChange={(event) => {
                        field.handleChange(event.target.value)
                        clearError('fullName')
                      }}
                    />
                  </FormControl>
                )}
              </form.Field>
              <form.Field name="phone">
                {(field) => (
                  <FormControl
                    id="new-lead-phone"
                    label="Phone number"
                    required
                    error={fieldErrors.phone}
                  >
                    <TextInput
                      autoComplete="tel"
                      type="tel"
                      maxLength={20}
                      value={field.state.value}
                      onChange={(event) => {
                        field.handleChange(event.target.value)
                        clearError('phone')
                      }}
                    />
                  </FormControl>
                )}
              </form.Field>
              <form.Field name="email">
                {(field) => (
                  <FormControl id="new-lead-email" label="Email address" error={fieldErrors.email}>
                    <TextInput
                      autoComplete="email"
                      type="email"
                      maxLength={254}
                      value={field.state.value}
                      onChange={(event) => {
                        field.handleChange(event.target.value)
                        clearError('email')
                      }}
                    />
                  </FormControl>
                )}
              </form.Field>
              <form.Field name="location">
                {(field) => (
                  <FormControl
                    id="new-lead-location"
                    label="Current city or location"
                    error={fieldErrors.location}
                  >
                    <TextInput
                      maxLength={255}
                      value={field.state.value}
                      onChange={(event) => {
                        field.handleChange(event.target.value)
                        clearError('location')
                      }}
                    />
                  </FormControl>
                )}
              </form.Field>
              <form.Field name="division">
                {(field) => (
                  <DropdownSelect
                    id="new-lead-division"
                    label="Division"
                    value={field.state.value}
                    options={[...LEAD_DIVISIONS]}
                    onChange={(value) => field.handleChange(value as LeadDivision)}
                  />
                )}
              </form.Field>
              <form.Field name="source">
                {(field) => (
                  <DropdownSelect
                    id="new-lead-source"
                    label="Lead source"
                    value={field.state.value}
                    options={[...LEAD_SOURCES]}
                    onChange={(value) => field.handleChange(value as LeadSource)}
                  />
                )}
              </form.Field>
              <form.Field name="budgetRange">
                {(field) => (
                  <FormControl
                    id="new-lead-budgetRange"
                    label="Budget range"
                    description="Optional prospect-provided range."
                    error={fieldErrors.budgetRange}
                  >
                    <TextInput
                      maxLength={100}
                      value={field.state.value}
                      onChange={(event) => {
                        field.handleChange(event.target.value)
                        clearError('budgetRange')
                      }}
                    />
                  </FormControl>
                )}
              </form.Field>
              <form.Field name="estimatedValue">
                {(field) => (
                  <FormControl
                    id="new-lead-estimatedValue"
                    label="Estimated value (NGN)"
                    error={fieldErrors.estimatedValue}
                  >
                    <TextInput
                      inputMode="decimal"
                      placeholder="0"
                      value={field.state.value}
                      onChange={(event) => {
                        field.handleChange(event.target.value)
                        clearError('estimatedValue')
                      }}
                    />
                  </FormControl>
                )}
              </form.Field>
              <form.Field name="notes">
                {(field) => (
                  <FormControl
                    id="new-lead-notes"
                    label="Initial notes"
                    className="tablet:col-span-2"
                  >
                    <TextArea
                      rows={4}
                      maxLength={5000}
                      placeholder="What did the prospect ask about?"
                      value={field.state.value}
                      onChange={(event) => field.handleChange(event.target.value)}
                    />
                  </FormControl>
                )}
              </form.Field>
            </FormSection>
            {canListCampaigns ? (
              <section
                className="border-border-subtle space-y-4 border-t pt-5"
                aria-labelledby="lead-routing-heading"
              >
                <div>
                  <h3
                    id="lead-routing-heading"
                    className="text-label text-text-primary font-semibold"
                  >
                    Campaign and ownership
                  </h3>
                  <p className="text-caption text-text-secondary mt-1">
                    Link this lead to a campaign and choose who will follow up.
                  </p>
                </div>
                <div className="tablet:grid-cols-2 grid gap-4">
                  <form.Field name="campaignId">
                    {(field) => (
                      <DropdownSelect
                        label="Campaign"
                        value={field.state.value}
                        options={[
                          { value: '', label: 'No campaign' },
                          ...campaigns.map((campaign) => ({
                            value: String(campaign.id),
                            label: campaign.name,
                          })),
                        ]}
                        disabled={campaignsQuery.isPending}
                        onChange={(campaignId) => {
                          field.handleChange(campaignId)
                          form.setFieldValue('assignedToId', '')
                          setFormError('')
                        }}
                      />
                    )}
                  </form.Field>
                  <form.Field name="branchId">
                    {(field) => (
                      <DropdownSelect
                        label="Branch"
                        value={field.state.value}
                        options={[
                          { value: '', label: 'No branch selected' },
                          ...branches.map((branch) => ({
                            value: String(branch.id),
                            label: branch.name,
                          })),
                        ]}
                        disabled={routingQuery.isPending}
                        onChange={(branchId) => {
                          field.handleChange(branchId)
                          form.setFieldValue('assignedToId', '')
                          setFormError('')
                        }}
                      />
                    )}
                  </form.Field>
                  <form.Field name="assignedToId">
                    {(field) => {
                      const available = getAvailableLeadAssignees(
                        assignees,
                        campaigns,
                        form.state.values.campaignId,
                        form.state.values.branchId,
                      )
                      const selectedCampaign = campaigns.find(
                        (campaign) => campaign.id === Number(form.state.values.campaignId),
                      )
                      const assignmentHint = form.state.values.campaignId
                        ? !selectedCampaign
                          ? 'Campaign responder details are unavailable. Clear the campaign selection or try again.'
                          : selectedCampaign.responder_employee_ids?.length
                            ? available.length
                              ? 'Only responders configured for this campaign can be assigned.'
                              : 'No configured responder can take leads for the selected branch. Change the branch or leave the lead unassigned.'
                            : available.length
                              ? 'No responders are configured for this campaign. Only its eligible creator can be assigned.'
                              : 'This campaign has no eligible responder. Leave the lead unassigned or ask a campaign manager to configure one.'
                        : assignees.length === 0 &&
                            canListCampaigns &&
                            !routingQuery.isPending &&
                            !routingQuery.isError
                          ? 'No eligible assignees are available in your scope. You can leave the lead unassigned.'
                          : ''
                      return (
                        <div className="space-y-1.5">
                          <DropdownSelect
                            label="Assigned to"
                            value={field.state.value}
                            options={[
                              { value: '', label: 'Leave unassigned' },
                              ...available.map((employee) => ({
                                value: String(employee.id),
                                label: employee.name,
                              })),
                            ]}
                            disabled={routingQuery.isPending}
                            onChange={(assigneeId) => {
                              field.handleChange(assigneeId)
                              setFormError('')
                            }}
                          />
                          {assignmentHint ? (
                            <p className="text-caption text-text-muted" role="status">
                              {assignmentHint}
                            </p>
                          ) : null}
                        </div>
                      )
                    }}
                  </form.Field>
                </div>
              </section>
            ) : null}
            <section
              className="border-border-subtle space-y-4 border-t pt-5"
              aria-labelledby="lead-followup-heading"
            >
              <div>
                <h3
                  id="lead-followup-heading"
                  className="text-label text-text-primary font-semibold"
                >
                  Next follow-up
                </h3>
                <p className="text-caption text-text-secondary mt-1">
                  Set a dated next action when one has been agreed.
                </p>
              </div>
              <div className="tablet:grid-cols-2 grid gap-4">
                <form.Field name="nextAction">
                  {(field) => (
                    <FormControl
                      id="new-lead-nextAction"
                      label="Next action"
                      error={fieldErrors.nextAction}
                    >
                      <TextInput
                        maxLength={255}
                        placeholder="e.g. Share the property brochure"
                        value={field.state.value}
                        onChange={(event) => {
                          field.handleChange(event.target.value)
                          clearError('nextAction')
                        }}
                      />
                    </FormControl>
                  )}
                </form.Field>
                <div className="tablet:grid-cols-2 grid gap-3">
                  <form.Field name="followUpDate">
                    {(field) => (
                      <FormControl
                        id="new-lead-followUpDate"
                        label="Follow-up date"
                        error={fieldErrors.followUpDate}
                      >
                        <DatePickerField
                          value={field.state.value}
                          onValueChange={(value) => {
                            field.handleChange(value)
                            clearError('followUpDate')
                          }}
                          clearable
                        />
                      </FormControl>
                    )}
                  </form.Field>
                  <form.Field name="followUpTime">
                    {(field) => (
                      <FormControl
                        id="new-lead-followUpTime"
                        label="Follow-up time"
                        error={fieldErrors.followUpTime}
                      >
                        <TimePickerField
                          value={field.state.value}
                          onValueChange={(value) => {
                            field.handleChange(value)
                            clearError('followUpTime')
                          }}
                          clearable
                        />
                      </FormControl>
                    )}
                  </form.Field>
                </div>
              </div>
            </section>
            <div className="border-border-subtle flex flex-wrap justify-end gap-2 border-t pt-4">
              <Link
                to="/marketing/lead-journal"
                className="rounded-control focus-visible:shadow-focus-ring border-border-strong text-text-primary hover:bg-surface-muted text-label inline-flex min-h-11 items-center justify-center border px-4 py-2 font-semibold focus-visible:outline-none"
              >
                Cancel
              </Link>
              <Button type="submit" isLoading={mutation.isPending}>
                Register lead
              </Button>
            </div>
          </Card>
          <Card className="h-fit min-w-0 space-y-3">
            <div className="flex items-start gap-3">
              <span className="bg-nav-area-marketing-soft text-nav-area-marketing rounded-control inline-flex size-10 shrink-0 items-center justify-center">
                <Clock3 size={18} aria-hidden="true" />
              </span>
              <div>
                <h2 className="text-label text-text-primary font-semibold">First response SLA</h2>
                <p className="text-h3 text-text-primary mt-1 font-semibold">30 minutes</p>
              </div>
            </div>
            <p className="text-body-sm text-text-secondary">
              A new lead is due for its first response within 30 minutes of registration.
            </p>
            {routingQuery.isPending && canListCampaigns ? (
              <p className="text-caption text-text-muted" role="status">
                Loading permitted ownership choices…
              </p>
            ) : null}
          </Card>
        </form>
      </div>
    </PageLayout>
  )
}
