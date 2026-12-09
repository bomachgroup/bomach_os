import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { ArrowLeft, Check, Mail, Send, Users } from 'lucide-react'

import { authSessionQueryOptions, hasPermission } from '@/shared/auth/session'
import { presentError } from '@/shared/errors'
import { Alert } from '@/shared/ui/alert'
import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'
import { CreationFlowStepper } from '@/shared/ui/creation-flow'
import { Dialog } from '@/shared/ui/dialog'
import { DropdownSelect } from '@/shared/ui/dropdown-select'
import { EmptyState, SectionErrorState, Skeleton } from '@/shared/ui/feedback-states'
import { FormControl, TextArea, TextInput } from '@/shared/ui/form-control'
import { FormSection } from '@/shared/ui/form-section'
import { ResponsivePageActionLabel } from '@/shared/ui/page-header'
import { PageLayout } from '@/shared/ui/page-layout'
import { StatusChip, type StatusTone } from '@/shared/ui/status-chip'

import type { EmailPreviewDto } from '../features/content/content.api'
import { marketingContentApi } from '../features/content/content.api'
import {
  marketingContentQueryKeys,
  marketingContentQueries,
} from '../features/content/content.queries'
import type { MarketingEmailSearch } from '../features/content/content.search'

function scopeKey(permissions: Record<string, string[]>, employeeId: string) {
  const signature = Object.entries(permissions)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, value]) => `${key}:${[...value].sort().join(',')}`)
    .join('|')
  return `${employeeId}:${signature}`
}

function statusTone(status: string): StatusTone {
  if (status === 'sent') return 'success'
  if (status === 'failed') return 'danger'
  return 'neutral'
}

function parseManualRecipients(value: string) {
  return value
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const [first, ...rest] = line.split(',').map((part) => part.trim())
      const email = first.includes('@') ? first : (rest[0] ?? '')
      const name = first.includes('@') ? rest.join(', ') : first
      return { email, name }
    })
    .filter((recipient) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipient.email))
}

function invalidManualRecipientCount(value: string) {
  return (
    value
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean).length - parseManualRecipients(value).length
  )
}

export function MarketingEmailPage() {
  const search = useSearch({ from: '/_protected/marketing/email-center' }) as MarketingEmailSearch
  const navigate = useNavigate({ from: '/marketing/email-center' })
  const session = useQuery(authSessionQueryOptions())
  const client = useQueryClient()
  const userId = session.data?.user.id ?? 0
  const key = scopeKey(session.data?.permissions ?? {}, String(session.data?.employee.id ?? ''))
  const canList = hasPermission(session.data?.permissions ?? {}, 'marketing_campaigns', 'list')
  const canSend = hasPermission(session.data?.permissions ?? {}, 'marketing_campaigns', 'create')
  const canCompose = canList && canSend
  const audienceQuery = useQuery({
    ...marketingContentQueries.emailAudiences(userId, key),
    enabled: userId > 0 && canList,
  })
  const campaignParams = {
    search: search.q || undefined,
    status: search.status === 'all' ? undefined : search.status,
    limit: 50,
  }
  const historyQuery = useQuery({
    ...marketingContentQueries.emailCampaigns(userId, key, campaignParams),
    enabled: userId > 0 && canList,
  })
  const [selectedCampaignId, setSelectedCampaignId] = useState<number | null>(null)
  const detailQuery = useQuery({
    ...marketingContentQueries.emailCampaign(userId, key, selectedCampaignId ?? 0),
    enabled: userId > 0 && canList && selectedCampaignId !== null,
  })
  const [selectedGroups, setSelectedGroups] = useState<string[]>([])
  const [manualText, setManualText] = useState('')
  const [subject, setSubject] = useState('')
  const [body, setBody] = useState('')
  const [preview, setPreview] = useState<EmailPreviewDto | null>(null)
  const [composerOpen, setComposerOpen] = useState(false)
  const [composerStep, setComposerStep] = useState<'compose' | 'audience'>('compose')
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'danger'; message: string } | null>(
    null,
  )

  function updateSearch(partial: Partial<MarketingEmailSearch>) {
    void navigate({ search: (previous: MarketingEmailSearch) => ({ ...previous, ...partial }) })
  }

  function updateAudience(update: () => void) {
    update()
    setPreview(null)
    previewMutation.reset()
  }

  const manualRecipients = parseManualRecipients(manualText)
  const invalidRecipientCount = invalidManualRecipientCount(manualText)
  const invalidate = (campaignId: number) =>
    Promise.all([
      client.invalidateQueries({
        queryKey: [...marketingContentQueryKeys.scoped(userId, key), 'email-campaigns'],
      }),
      client.invalidateQueries({ queryKey: marketingContentQueryKeys.emailAudiences(userId, key) }),
      client.invalidateQueries({
        queryKey: marketingContentQueryKeys.emailCampaign(userId, key, campaignId),
      }),
    ])
  const previewMutation = useMutation({
    mutationFn: () =>
      marketingContentApi.previewEmail({
        audience_groups: selectedGroups,
        manual_recipients: manualRecipients,
      }),
    onSuccess: setPreview,
  })
  const sendMutation = useMutation({
    mutationFn: () =>
      marketingContentApi.sendEmail({
        audience_groups: selectedGroups,
        manual_recipients: manualRecipients,
        subject: subject.trim(),
        body: body.trim(),
      }),
    onSuccess: async ({ campaign }) => {
      setConfirmOpen(false)
      setComposerOpen(false)
      setComposerStep('compose')
      setFeedback({
        tone: campaign.failed_count ? 'danger' : 'success',
        message:
          campaign.status === 'sent'
            ? `Campaign sent to ${campaign.sent_count} recipients.`
            : `Send finished with ${campaign.failed_count} failed recipient${campaign.failed_count === 1 ? '' : 's'}.`,
      })
      setSelectedGroups([])
      setManualText('')
      setSubject('')
      setBody('')
      setPreview(null)
      await invalidate(campaign.id)
    },
  })

  function openComposer() {
    setFeedback(null)
    setPreview(null)
    previewMutation.reset()
    sendMutation.reset()
    setComposerStep('compose')
    setComposerOpen(true)
  }

  function closeComposer(open: boolean) {
    if (!open && sendMutation.isPending) return
    setComposerOpen(open)
    if (!open) setComposerStep('compose')
  }

  const audiences = audienceQuery.data?.audiences ?? []
  const campaigns = historyQuery.data?.campaigns ?? []
  const groupsReady = selectedGroups.length > 0 || manualRecipients.length > 0
  const canRequestPreview = groupsReady && invalidRecipientCount === 0 && !previewMutation.isPending
  const messageReady = Boolean(subject.trim() && body.trim())
  const sendReady = Boolean(preview && preview.count > 0 && messageReady && canSend)
  const isComposeStep = composerStep === 'compose'
  const emailSteps = [
    {
      id: 'message',
      label: 'Write the message',
      compactLabel: 'Message',
      title: 'Write your email',
      detail: 'Add a subject and message before selecting recipients.',
    },
    {
      id: 'recipients',
      label: 'Choose recipients',
      compactLabel: 'Recipients',
      title: 'Choose recipients',
      detail: 'Select groups or add individual addresses.',
    },
  ] as const

  return (
    <PageLayout
      title="Email marketing"
      subtitle="Create and review email campaigns."
      actionsInline
      leading={
        <span className="bg-nav-area-marketing-soft text-nav-area-marketing rounded-control flex size-10 items-center justify-center">
          <Mail className="size-5" aria-hidden="true" />
        </span>
      }
      actions={
        canCompose ? (
          <Button
            onClick={openComposer}
            size="sm"
            aria-label="Compose email"
            className="max-[480px]:text-caption max-[480px]:min-h-9 max-[480px]:px-3 max-[361px]:size-9 max-[361px]:px-0"
            leadingIcon={<Send className="size-4" aria-hidden="true" />}
          >
            <ResponsivePageActionLabel full="Compose email" compact="Compose" />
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
        {!canCompose ? (
          <Alert tone="info">
            {canSend
              ? 'Your role needs access to email audiences before you can compose a campaign.'
              : 'You can review campaign history, but your role does not have permission to compose or send campaigns.'}
          </Alert>
        ) : null}

        <Card className="tablet:p-5 space-y-4 p-4" elevation="sm">
          <div className="flex min-w-0 flex-wrap items-end justify-between gap-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-h3 text-text-primary font-semibold">Email campaign history</h2>
                {historyQuery.data ? (
                  <span className="rounded-control bg-surface-muted text-caption text-text-secondary inline-flex min-h-7 items-center px-2.5 tabular-nums">
                    {historyQuery.data.count} campaigns
                  </span>
                ) : null}
              </div>
              <p className="text-body-sm text-text-secondary mt-1">
                Review recorded send status and delivery totals.
              </p>
            </div>
            <div className="grid w-full min-w-0 grid-cols-1 gap-3 min-[480px]:grid-cols-2">
              <FormControl id="email-history-search" label="Search history">
                <TextInput
                  value={search.q}
                  onChange={(event) => updateSearch({ q: event.target.value })}
                  placeholder="Subject or message"
                />
              </FormControl>
              <FormControl id="email-history-status" label="Status">
                <DropdownSelect
                  value={search.status}
                  options={[
                    { value: 'all', label: 'All statuses' },
                    { value: 'sent', label: 'Sent' },
                    { value: 'failed', label: 'Failed' },
                    { value: 'draft', label: 'Draft' },
                  ]}
                  onChange={(status) =>
                    updateSearch({ status: status as MarketingEmailSearch['status'] })
                  }
                />
              </FormControl>
            </div>
          </div>
          {historyQuery.isError && historyQuery.data ? (
            <SectionErrorState
              error={historyQuery.error}
              description="Saved campaign history is still shown. Try again to refresh it."
              onRetry={() => void historyQuery.refetch()}
            />
          ) : null}
          {historyQuery.isLoading ? (
            <div className="space-y-3">
              {[1, 2, 3].map((item) => (
                <Skeleton key={item} className="h-20" />
              ))}
            </div>
          ) : historyQuery.isError && !historyQuery.data ? (
            <SectionErrorState
              error={historyQuery.error}
              onRetry={() => void historyQuery.refetch()}
            />
          ) : campaigns.length === 0 ? (
            <EmptyState
              title="No email campaigns yet"
              description="Completed campaigns will appear here with their delivery totals."
            />
          ) : (
            <ul className="desktop:grid-cols-2 grid min-w-0 gap-3">
              {campaigns.map((campaign) => (
                <li
                  key={campaign.id}
                  className="bg-surface-muted/45 border-border-subtle rounded-control shadow-elevation-sm min-w-0 border p-4"
                >
                  <div className="flex min-w-0 items-start justify-between gap-3">
                    <h3 className="text-label text-text-primary min-w-0 font-semibold break-words">
                      {campaign.subject}
                    </h3>
                    <StatusChip
                      dense
                      className="shrink-0 capitalize"
                      label={campaign.status}
                      tone={statusTone(campaign.status)}
                    />
                  </div>
                  <div className="mt-2 min-w-0">
                    <p className="text-caption text-text-secondary mt-1">
                      {campaign.sent_count} sent · {campaign.failed_count} failed ·{' '}
                      {campaign.recipient_count} recipients
                    </p>
                  </div>
                  <div className="border-border-subtle mt-3 flex min-w-0 flex-wrap items-center justify-between gap-3 border-t pt-3">
                    <div className="min-w-0">
                      <p className="text-caption text-text-secondary">
                        {new Intl.DateTimeFormat('en-NG', {
                          dateStyle: 'medium',
                          timeStyle: 'short',
                        }).format(new Date(campaign.sent_at || campaign.created_at))}
                      </p>
                      {campaign.created_by_name?.trim() ? (
                        <p className="text-caption text-text-muted mt-0.5">
                          Created by {campaign.created_by_name}
                        </p>
                      ) : null}
                    </div>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setSelectedCampaignId(campaign.id)}
                    >
                      View details
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <Dialog
        open={composerOpen}
        onOpenChange={closeComposer}
        title="Compose email campaign"
        description={
          isComposeStep
            ? 'Step 1 of 2 · Write the message.'
            : 'Step 2 of 2 · Choose who should receive it.'
        }
        size="xl"
        fitContent
        compactOnMobile
        dismissDisabled={sendMutation.isPending}
        footer={
          isComposeStep ? (
            <div className="flex w-full flex-wrap justify-end gap-2">
              <Button
                variant="outline"
                disabled={sendMutation.isPending}
                onClick={() => closeComposer(false)}
              >
                Cancel
              </Button>
              <Button
                disabled={!messageReady}
                onClick={() => setComposerStep('audience')}
                leadingIcon={<Users className="size-4" aria-hidden="true" />}
              >
                Choose recipients
              </Button>
            </div>
          ) : (
            <div className="flex w-full flex-wrap items-center justify-between gap-2">
              <Button
                variant="outline"
                onClick={() => setComposerStep('compose')}
                leadingIcon={<ArrowLeft className="size-4" aria-hidden="true" />}
              >
                Back to message
              </Button>
              <Button
                onClick={() => setConfirmOpen(true)}
                disabled={!sendReady || sendMutation.isPending}
                leadingIcon={<Check className="size-4" aria-hidden="true" />}
              >
                Review and send
              </Button>
            </div>
          )
        }
      >
        <div className="space-y-5">
          <CreationFlowStepper
            ariaLabel="Email campaign setup"
            steps={emailSteps}
            currentStep={isComposeStep ? 0 : 1}
            maxSelectableStep={isComposeStep ? 0 : 1}
            onStepSelect={(step) => setComposerStep(step === 0 ? 'compose' : 'audience')}
            variant="horizontal"
            eyebrow="Campaign setup"
            hideDetailBelow480
          />

          {isComposeStep ? (
            <FormSection aria-label="Compose email message" className="space-y-4">
              <div>
                <h3 className="text-h3 text-text-primary font-semibold">Write your email</h3>
                <p className="text-body-sm text-text-secondary mt-1">
                  Your message is not sent until you review and confirm the final delivery.
                </p>
              </div>
              <FormControl id="email-subject" label="Subject" required>
                <TextInput
                  value={subject}
                  maxLength={255}
                  onChange={(event) => {
                    setSubject(event.target.value)
                    setPreview(null)
                    previewMutation.reset()
                  }}
                  autoComplete="off"
                />
              </FormControl>
              <FormControl id="email-body" label="Message" required>
                <TextArea
                  rows={9}
                  value={body}
                  onChange={(event) => {
                    setBody(event.target.value)
                    setPreview(null)
                    previewMutation.reset()
                  }}
                />
              </FormControl>
            </FormSection>
          ) : (
            <FormSection aria-label="Choose email recipients" className="space-y-4">
              <div>
                <h3 className="text-h3 text-text-primary font-semibold">Choose recipients</h3>
                <p className="text-body-sm text-text-secondary mt-1">
                  Select one or more contact groups, or enter individual recipients.
                </p>
              </div>
              {audienceQuery.isLoading ? (
                <div className="tablet:grid-cols-2 grid grid-cols-1 gap-3">
                  {[1, 2, 3, 4].map((item) => (
                    <Skeleton key={item} className="h-20" />
                  ))}
                </div>
              ) : audienceQuery.isError && !audienceQuery.data ? (
                <SectionErrorState
                  error={audienceQuery.error}
                  onRetry={() => void audienceQuery.refetch()}
                />
              ) : (
                <div className="tablet:grid-cols-2 wide:grid-cols-4 grid min-w-0 grid-cols-1 gap-3">
                  {audiences
                    .filter((group) => group.key !== 'manual')
                    .map((group) => {
                      const checked = selectedGroups.includes(group.key)
                      return (
                        <label
                          key={group.key}
                          className={`rounded-control border p-4 transition-colors ${checked ? 'border-nav-area-marketing bg-nav-area-marketing-soft/40' : 'border-border-subtle bg-surface hover:bg-surface-muted'}`}
                        >
                          <span className="flex items-start justify-between gap-3">
                            <span>
                              <span className="text-label text-text-primary block font-semibold">
                                {group.label}
                              </span>
                              <span className="text-caption text-text-secondary mt-1 block">
                                {group.count} available
                              </span>
                            </span>
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() =>
                                updateAudience(() =>
                                  setSelectedGroups((current) =>
                                    checked
                                      ? current.filter((value) => value !== group.key)
                                      : [...current, group.key],
                                  ),
                                )
                              }
                              className="accent-primary mt-1 size-4 shrink-0"
                              aria-label={`Include ${group.label}`}
                            />
                          </span>
                        </label>
                      )
                    })}
                </div>
              )}
              {audienceQuery.isError && audienceQuery.data ? (
                <SectionErrorState
                  error={audienceQuery.error}
                  description="Saved audience groups are still available. Try again to refresh them."
                  onRetry={() => void audienceQuery.refetch()}
                />
              ) : null}
              <FormControl
                id="email-manual-recipients"
                label="Additional recipients"
                description="Enter one recipient per line as email, name or name, email."
              >
                <TextArea
                  rows={3}
                  value={manualText}
                  onChange={(event) => updateAudience(() => setManualText(event.target.value))}
                  placeholder={'person@example.com, Alex Example'}
                />
              </FormControl>
              {invalidRecipientCount > 0 ? (
                <Alert tone="warning" role="alert">
                  {invalidRecipientCount} recipient line{invalidRecipientCount === 1 ? '' : 's'}{' '}
                  {invalidRecipientCount === 1 ? 'needs' : 'need'} a valid email address before you
                  can preview.
                </Alert>
              ) : null}
              <div className="border-border-subtle flex flex-wrap items-center justify-between gap-3 border-t pt-4">
                <p className="text-caption text-text-secondary max-w-xl">
                  Preview resolves current group membership and identifies any skipped entries.
                </p>
                <Button
                  variant="outline"
                  onClick={() => {
                    setFeedback(null)
                    previewMutation.mutate()
                  }}
                  disabled={!canRequestPreview}
                  isLoading={previewMutation.isPending}
                >
                  Preview recipients
                </Button>
              </div>
              {previewMutation.isError ? (
                <SectionErrorState
                  error={previewMutation.error}
                  description="Recipients were not previewed. Your selection is still here."
                  onRetry={() => previewMutation.mutate()}
                />
              ) : null}
              {preview ? (
                <div className="space-y-3" role="status" aria-live="polite">
                  <div className="tablet:grid-cols-3 grid grid-cols-2 gap-3">
                    <CountCard label="Recipients" value={preview.count} />
                    <CountCard label="Skipped" value={preview.skipped_count} />
                    <CountCard label="Groups" value={preview.audience_groups.length} />
                  </div>
                  {preview.count === 0 ? (
                    <Alert tone="warning">
                      No deliverable recipients were found. Update the group selection or addresses
                      to continue.
                    </Alert>
                  ) : null}
                  <div className="rounded-control border-border-subtle overflow-hidden border">
                    <div className="bg-surface-muted flex items-center justify-between gap-3 px-3 py-2">
                      <h4 className="text-label text-text-primary font-semibold">
                        Resolved recipient preview
                      </h4>
                      <span className="text-caption text-text-secondary tabular-nums">
                        {preview.recipients.length} shown
                      </span>
                    </div>
                    <ul className="divide-border-subtle max-h-48 divide-y overflow-y-auto">
                      {preview.recipients.map((recipient, index) => (
                        <li
                          key={`${recipient.email}-${index}`}
                          className="flex min-w-0 flex-wrap items-center justify-between gap-2 px-3 py-2.5"
                        >
                          <div className="min-w-0">
                            <p className="text-body-sm text-text-primary font-semibold break-words">
                              {recipient.name || recipient.email}
                            </p>
                            <p className="text-caption text-text-secondary break-all">
                              {recipient.email}
                            </p>
                          </div>
                          <StatusChip
                            dense
                            label={recipient.source_group.replaceAll('_', ' ')}
                            tone="neutral"
                          />
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              ) : null}
            </FormSection>
          )}
        </div>
      </Dialog>

      <Dialog
        open={confirmOpen}
        onOpenChange={(open) => {
          if (!sendMutation.isPending) setConfirmOpen(open)
        }}
        title="Send this email campaign?"
        description="Sending is immediate and cannot be recalled. Confirm the recipients and message before you continue."
        size="lg"
        fitContent
        compactOnMobile
        dismissDisabled={sendMutation.isPending}
        footer={
          <div className="flex flex-wrap justify-end gap-2">
            <Button
              variant="outline"
              disabled={sendMutation.isPending}
              onClick={() => setConfirmOpen(false)}
            >
              Go back
            </Button>
            <Button
              isLoading={sendMutation.isPending}
              disabled={!sendReady}
              onClick={() => sendMutation.mutate()}
              leadingIcon={<Send className="size-4" aria-hidden="true" />}
            >
              Send now
            </Button>
          </div>
        }
      >
        {preview ? (
          <div className="space-y-4">
            <div className="tablet:grid-cols-3 grid grid-cols-2 gap-3">
              <CountCard label="Recipients" value={preview.count} />
              <CountCard label="Skipped" value={preview.skipped_count} />
              <CountCard label="Groups" value={preview.audience_groups.length} />
            </div>
            <div className="rounded-control border-border-subtle overflow-hidden border">
              <div className="bg-surface-muted flex items-center justify-between gap-3 px-3 py-2">
                <h3 className="text-label text-text-primary font-semibold">Recipient list</h3>
                <span className="text-caption text-text-secondary">
                  {preview.recipients.length}
                </span>
              </div>
              <ul className="divide-border-subtle max-h-64 divide-y overflow-y-auto">
                {preview.recipients.map((recipient, index) => (
                  <li
                    key={`${recipient.email}-${index}`}
                    className="flex min-w-0 flex-wrap items-center justify-between gap-2 px-3 py-2.5"
                  >
                    <div className="min-w-0">
                      <p className="text-body-sm text-text-primary font-semibold break-words">
                        {recipient.name || recipient.email}
                      </p>
                      <p className="text-caption text-text-secondary break-all">
                        {recipient.email}
                      </p>
                    </div>
                    <StatusChip
                      dense
                      label={recipient.source_group.replaceAll('_', ' ')}
                      tone="neutral"
                    />
                  </li>
                ))}
              </ul>
            </div>
            <div className="rounded-control bg-surface-muted p-3">
              <p className="text-label text-text-primary font-semibold">Subject</p>
              <p className="text-body-sm text-text-secondary mt-1 break-words">{subject}</p>
              <p className="text-label text-text-primary mt-3 font-semibold">Message</p>
              <p className="text-body-sm text-text-secondary mt-1 max-h-28 overflow-y-auto break-words whitespace-pre-wrap">
                {body}
              </p>
            </div>
            <Alert tone="warning" title="Final confirmation required">
              The recipient selection is resolved again at send time. Continue only if the current
              audience and this exact message are ready.
            </Alert>
            {sendMutation.isError ? (
              <Alert tone="danger" role="alert" title="Send could not be confirmed">
                {presentError(sendMutation.error, 'form-submit').message} Check campaign history
                before trying again in case the provider accepted part of the message.
              </Alert>
            ) : null}
          </div>
        ) : (
          <EmptyState
            title="Recipient preview is missing"
            description="Go back to the audience step and preview recipients before sending."
            action={
              <Button variant="outline" onClick={() => setConfirmOpen(false)}>
                Back to audience
              </Button>
            }
          />
        )}
      </Dialog>

      <Dialog
        open={selectedCampaignId !== null}
        onOpenChange={(open) => {
          if (!open) setSelectedCampaignId(null)
        }}
        title={detailQuery.data?.subject ?? 'Email campaign details'}
        description="Review the recorded message and delivery result for each resolved recipient."
        size="lg"
        fitContent
        compactOnMobile
        footer={
          <div className="flex justify-end">
            <Button variant="outline" onClick={() => setSelectedCampaignId(null)}>
              Close
            </Button>
          </div>
        }
      >
        {detailQuery.isError && detailQuery.data ? (
          <SectionErrorState
            error={detailQuery.error}
            description="Saved delivery details are still shown. Try again to refresh them."
            onRetry={() => void detailQuery.refetch()}
          />
        ) : null}
        {detailQuery.isLoading ? (
          <div className="space-y-3">
            <Skeleton className="h-16" />
            <Skeleton className="h-48" />
          </div>
        ) : detailQuery.isError && !detailQuery.data ? (
          <SectionErrorState error={detailQuery.error} onRetry={() => void detailQuery.refetch()} />
        ) : detailQuery.data ? (
          <div className="space-y-4">
            <div className="tablet:grid-cols-4 grid grid-cols-2 gap-3">
              <CountCard label="Recipients" value={detailQuery.data.recipient_count} />
              <CountCard label="Sent" value={detailQuery.data.sent_count} />
              <CountCard label="Failed" value={detailQuery.data.failed_count} />
              <div className="rounded-control bg-surface-muted p-3">
                <p className="text-caption text-text-secondary">Status</p>
                <div className="mt-1">
                  <StatusChip
                    dense
                    label={detailQuery.data.status}
                    tone={statusTone(detailQuery.data.status)}
                  />
                </div>
              </div>
            </div>
            <div className="rounded-control bg-surface-muted p-3">
              <p className="text-label text-text-primary font-semibold">Message</p>
              <p className="text-body-sm text-text-secondary mt-2 break-words whitespace-pre-wrap">
                {detailQuery.data.body}
              </p>
            </div>
            <div className="rounded-control border-border-subtle overflow-hidden border">
              <h3 className="bg-surface-muted text-label text-text-primary px-3 py-2 font-semibold">
                Recipient delivery
              </h3>
              <ul className="divide-border-subtle max-h-80 divide-y overflow-y-auto">
                {(detailQuery.data.recipients ?? []).map((recipient, index) => (
                  <li
                    key={`${recipient.email}-${index}`}
                    className="flex min-w-0 flex-wrap items-start justify-between gap-3 px-3 py-3"
                  >
                    <div className="min-w-0">
                      <p className="text-body-sm text-text-primary font-semibold break-words">
                        {recipient.name || recipient.email}
                      </p>
                      <p className="text-caption text-text-secondary break-all">
                        {recipient.email}
                      </p>
                      {recipient.error ? (
                        <p className="text-caption text-danger mt-1 break-words">
                          {recipient.error}
                        </p>
                      ) : null}
                    </div>
                    <StatusChip
                      dense
                      label={recipient.status}
                      tone={statusTone(recipient.status)}
                    />
                  </li>
                ))}
              </ul>
            </div>
          </div>
        ) : (
          <EmptyState
            title="Campaign details unavailable"
            description="The delivery record could not be loaded."
          />
        )}
      </Dialog>
    </PageLayout>
  )
}

function CountCard({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-control bg-surface-muted p-3">
      <p className="text-caption text-text-secondary">{label}</p>
      <p className="text-h3 text-text-primary mt-1 font-semibold tabular-nums">{value}</p>
    </div>
  )
}
