import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CheckCircle2, FileUp, Megaphone, Play, Send } from 'lucide-react'
import { useEffect, useState } from 'react'

import {
  partnerPlacementApi,
  partnerPlacementQueryKeys,
  type PartnerWorkTask,
} from '@/modules/marketing/features/partner-placements/partner-placements.api'
import { useToast } from '@/shared/feedback/use-toast'
import { Alert } from '@/shared/ui/alert'
import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'
import { Dialog } from '@/shared/ui/dialog'
import { EmptyState, SectionErrorState, Skeleton } from '@/shared/ui/feedback-states'
import { FormControl, TextArea, TextInput } from '@/shared/ui/form-control'
import { StatusChip } from '@/shared/ui/status-chip'

const MAX_FILE_BYTES = 20 * 1024 * 1024
const MAX_REPORT_FILES = 5

function taskStatus(status: string) {
  if (status === 'approved') return { label: 'Approved', tone: 'success' as const }
  if (status === 'report_submitted') return { label: 'Under review', tone: 'info' as const }
  if (status === 'submitted') return { label: 'Awaiting review', tone: 'warning' as const }
  if (status === 'in_progress') return { label: 'In progress', tone: 'warning' as const }
  if (status === 'cancelled') return { label: 'Cancelled', tone: 'danger' as const }
  return { label: 'Assigned', tone: 'neutral' as const }
}

function dueLabel(value: string | null) {
  if (!value) return 'No due date'
  const date = new Date(`${value}T00:00:00`)
  return Number.isNaN(date.valueOf())
    ? 'No due date'
    : `Due ${date.toLocaleDateString('en-NG', { day: 'numeric', month: 'short', year: 'numeric' })}`
}

export function PartnerMarketingWork({
  partnerId,
  taskId,
}: {
  partnerId: number
  taskId?: number
}) {
  const client = useQueryClient()
  const { showToast } = useToast()
  const queryKey = [...partnerPlacementQueryKeys.partnerTasks, partnerId]
  const tasksQuery = useQuery({
    queryKey,
    queryFn: ({ signal }) => partnerPlacementApi.partnerTasks(signal),
    staleTime: 60_000,
  })
  const [reportTask, setReportTask] = useState<PartnerWorkTask | null>(null)
  const [note, setNote] = useState('')
  const [reach, setReach] = useState('')
  const [leadCount, setLeadCount] = useState('')
  const [files, setFiles] = useState<File[]>([])
  const [fileError, setFileError] = useState('')

  const refresh = async () => {
    await client.invalidateQueries({ queryKey })
  }
  const startMutation = useMutation({
    mutationFn: (taskId: number) => partnerPlacementApi.startPartnerTask(taskId),
    onSuccess: async () => {
      await refresh()
      showToast({
        title: 'Task started',
        description: 'You can now submit progress for this assignment.',
        tone: 'success',
      })
    },
  })
  const reportMutation = useMutation({
    mutationFn: () => {
      if (files.length > MAX_REPORT_FILES) {
        throw new Error(`Attach no more than ${MAX_REPORT_FILES} files.`)
      }
      if (files.some((file) => file.size <= 0 || file.size > MAX_FILE_BYTES)) {
        throw new Error('Each file must be larger than 0 bytes and no larger than 20 MB.')
      }
      return partnerPlacementApi.submitPartnerReport(reportTask!.id, {
        note: note.trim(),
        ...(reportTask?.requires_reach ? { reach: Number(reach) } : {}),
        ...(reportTask?.requires_lead_count ? { lead_count: Number(leadCount) } : {}),
        files,
      })
    },
    onSuccess: async () => {
      setReportTask(null)
      setNote('')
      setReach('')
      setLeadCount('')
      setFiles([])
      setFileError('')
      await refresh()
      showToast({
        title: 'Report submitted',
        description: 'Your report is with the Bomach team for review.',
        tone: 'success',
      })
    },
  })

  const tasks = tasksQuery.data?.items ?? []
  const linkedTask = tasks.find((task) => task.id === taskId)
  useEffect(() => {
    if (!taskId || !tasksQuery.isSuccess) return
    const element = document.getElementById(`partner-marketing-task-${taskId}`)
    if (!element) return
    element.scrollIntoView?.({ block: 'center', behavior: 'smooth' })
    element.focus({ preventScroll: true })
  }, [taskId, tasksQuery.data, tasksQuery.isSuccess])
  const openReport = (task: PartnerWorkTask) => {
    setReportTask(task)
    setNote('')
    setReach('')
    setLeadCount('')
    setFiles([])
    setFileError('')
    reportMutation.reset()
  }

  return (
    <>
      <Card className="overflow-hidden p-0" elevation="sm">
        <div className="border-border-subtle flex flex-wrap items-center justify-between gap-3 border-b px-4 py-4 sm:px-5">
          <div className="flex min-w-0 items-start gap-3">
            <span className="bg-nav-area-marketing-soft text-nav-area-marketing rounded-control flex size-10 shrink-0 items-center justify-center">
              <Megaphone className="size-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2 className="text-text-primary text-lg font-semibold">Marketing assignments</h2>
              <p className="text-caption text-text-secondary mt-1">
                Tasks assigned directly to your partner account.
              </p>
            </div>
          </div>
          <StatusChip
            label={tasksQuery.isPending ? 'Loading' : `${tasks.length} tasks`}
            tone="info"
          />
        </div>
        {taskId && tasksQuery.isSuccess && !linkedTask ? (
          <div className="px-4 pt-4 sm:px-5">
            <Alert tone="warning" role="status">
              This assignment is no longer available in your partner workspace.
            </Alert>
          </div>
        ) : null}
        {tasksQuery.isPending ? (
          <div className="space-y-3 p-4 sm:p-5">
            {Array.from({ length: 2 }, (_, index) => (
              <Skeleton key={index} className="h-28" />
            ))}
          </div>
        ) : tasksQuery.isError ? (
          <div className="p-4 sm:p-5">
            <SectionErrorState
              error={tasksQuery.error}
              description="Marketing assignments could not load."
              onRetry={() => void tasksQuery.refetch()}
            />
          </div>
        ) : tasks.length === 0 ? (
          <div className="p-4 sm:p-5">
            <EmptyState
              title="No Marketing assignments yet"
              description="When Bomach assigns you a Marketing task, its details and reporting requirements will appear here."
            />
          </div>
        ) : (
          <div className="space-y-3 p-4 sm:p-5">
            {tasks.map((task) => {
              const state = taskStatus(task.status)
              const latestReport = task.reports.at(-1)
              return (
                <article
                  key={task.id}
                  id={`partner-marketing-task-${task.id}`}
                  tabIndex={-1}
                  aria-label={task.id === taskId ? `Notification target: ${task.title}` : undefined}
                  className={`border-border-subtle bg-surface hover:border-primary/25 shadow-elevation-sm hover:shadow-elevation-md min-w-0 space-y-4 rounded-2xl border p-4 transition-[border-color,box-shadow] sm:p-5 ${task.id === taskId ? 'ring-primary/35 ring-offset-surface ring-2 ring-offset-2' : ''}`}
                >
                  <header className="flex min-w-0 items-start gap-3">
                    <span className="bg-nav-area-marketing-soft text-nav-area-marketing rounded-control flex size-10 shrink-0 items-center justify-center">
                      <Megaphone className="size-5" aria-hidden="true" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex min-w-0 flex-wrap items-center gap-2">
                        <h3 className="text-text-primary text-label min-w-0 font-semibold break-words">
                          {task.title}
                        </h3>
                        <StatusChip dense label={state.label} tone={state.tone} />
                      </div>
                      <p className="text-body-sm text-text-secondary mt-1 break-words">
                        {task.objective || 'No additional objective provided.'}
                      </p>
                    </div>
                  </header>
                  <dl className="text-caption text-text-secondary rounded-control bg-surface-muted desktop:grid-cols-4 grid min-w-0 grid-cols-2 gap-x-4 gap-y-3 p-3">
                    <div>
                      <dt>Due date</dt>
                      <dd className="text-text-primary mt-0.5 font-semibold">
                        {dueLabel(task.due_date)}
                      </dd>
                    </div>
                    <div>
                      <dt>Fee</dt>
                      <dd className="text-text-primary mt-0.5 font-semibold break-words">
                        {Number(task.fee) > 0
                          ? new Intl.NumberFormat('en-NG', {
                              style: 'currency',
                              currency: 'NGN',
                              maximumFractionDigits: 0,
                            }).format(Number(task.fee))
                          : 'No fee'}
                      </dd>
                    </div>
                    <div>
                      <dt>Campaign</dt>
                      <dd className="text-text-primary mt-0.5 font-semibold break-words">
                        {task.campaign_name || 'Not linked'}
                      </dd>
                    </div>
                    <div>
                      <dt>Report metrics</dt>
                      <dd className="text-text-primary mt-0.5 font-semibold break-words">
                        {[
                          task.requires_reach ? 'Reach' : '',
                          task.requires_lead_count ? 'Leads' : '',
                        ]
                          .filter(Boolean)
                          .join(' · ') || 'None'}
                      </dd>
                    </div>
                  </dl>
                  {task.proof_requirement ? (
                    <p className="text-caption text-text-secondary rounded-control bg-surface-muted p-3 break-words">
                      <span className="text-text-primary font-semibold">Evidence requested:</span>{' '}
                      {task.proof_requirement}
                    </p>
                  ) : null}
                  {latestReport?.status === 'rejected' ? (
                    <Alert tone="warning">
                      <span className="font-semibold">Update requested.</span>{' '}
                      {latestReport.review_note ||
                        'Review the feedback and submit a new report attempt.'}
                    </Alert>
                  ) : null}
                  {latestReport && latestReport.status !== 'rejected' ? (
                    <div className="border-border-subtle bg-surface-muted rounded-control flex min-w-0 flex-wrap items-center justify-between gap-2 border p-3">
                      <p className="text-caption text-text-secondary">
                        Report submitted{' '}
                        {new Date(latestReport.created_at).toLocaleDateString('en-NG')} ·{' '}
                        {latestReport.evidence.length} attachment
                        {latestReport.evidence.length === 1 ? '' : 's'}
                      </p>
                      <StatusChip
                        dense
                        label={taskStatus(latestReport.status).label}
                        tone={taskStatus(latestReport.status).tone}
                      />
                    </div>
                  ) : null}
                  <div className="border-border-subtle flex flex-wrap gap-2 border-t pt-3">
                    {task.status === 'assigned' ? (
                      <Button
                        size="sm"
                        className="w-full sm:w-auto"
                        leadingIcon={<Play className="size-4" aria-hidden="true" />}
                        isLoading={startMutation.isPending}
                        onClick={() => startMutation.mutate(task.id)}
                      >
                        Start task
                      </Button>
                    ) : null}
                    {['assigned', 'in_progress'].includes(task.status) ? (
                      <Button
                        size="sm"
                        className="w-full sm:w-auto"
                        variant={task.status === 'assigned' ? 'outline' : 'primary'}
                        leadingIcon={<Send className="size-4" aria-hidden="true" />}
                        onClick={() => openReport(task)}
                      >
                        Submit report
                      </Button>
                    ) : null}
                    {task.status === 'approved' ? (
                      <span className="text-caption text-success-foreground inline-flex items-center gap-1.5">
                        <CheckCircle2 className="size-4" aria-hidden="true" />
                        Approved
                      </span>
                    ) : null}
                  </div>
                </article>
              )
            })}
          </div>
        )}
        {startMutation.isError ? (
          <div className="p-4 pt-0">
            <Alert tone="danger" role="alert">
              {startMutation.error.message || 'The task could not be started.'}
            </Alert>
          </div>
        ) : null}
      </Card>

      <Dialog
        open={Boolean(reportTask)}
        onOpenChange={(open) => {
          if (!reportMutation.isPending && !open) setReportTask(null)
        }}
        title="Submit task report"
        description={reportTask?.title ?? 'Share your progress and supporting evidence.'}
        size="lg"
        dismissDisabled={reportMutation.isPending}
        footer={
          <div className="flex flex-wrap justify-end gap-2">
            <Button
              variant="outline"
              disabled={reportMutation.isPending}
              onClick={() => setReportTask(null)}
            >
              Cancel
            </Button>
            <Button
              leadingIcon={<Send className="size-4" aria-hidden="true" />}
              isLoading={reportMutation.isPending}
              disabled={
                (!note.trim() && files.length === 0) ||
                files.length > MAX_REPORT_FILES ||
                Boolean(fileError) ||
                (Boolean(reportTask?.requires_reach) && reach === '') ||
                (Boolean(reportTask?.requires_lead_count) && leadCount === '')
              }
              onClick={() => reportMutation.mutate()}
            >
              Send report
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          {reportMutation.isError || fileError ? (
            <Alert tone="danger" role="alert">
              {fileError || reportMutation.error?.message || 'The report could not be submitted.'}
            </Alert>
          ) : null}
          <FormControl
            id="partner-task-report-note"
            label="Progress update"
            description="Add a progress note or supporting evidence."
          >
            <TextArea
              rows={4}
              value={note}
              maxLength={10000}
              onChange={(event) => setNote(event.target.value)}
              placeholder="Describe your progress and results…"
            />
          </FormControl>
          {reportTask?.requires_reach || reportTask?.requires_lead_count ? (
            <div className="tablet:grid-cols-2 grid grid-cols-1 gap-3">
              {reportTask?.requires_reach ? (
                <FormControl id="partner-task-reach" label="Reach" required>
                  <TextInput
                    type="number"
                    min="0"
                    step="1"
                    value={reach}
                    onChange={(event) => setReach(event.target.value)}
                  />
                </FormControl>
              ) : null}
              {reportTask?.requires_lead_count ? (
                <FormControl id="partner-task-leads" label="Leads generated" required>
                  <TextInput
                    type="number"
                    min="0"
                    step="1"
                    value={leadCount}
                    onChange={(event) => setLeadCount(event.target.value)}
                  />
                </FormControl>
              ) : null}
            </div>
          ) : null}
          <FormControl
            id="partner-task-report-files"
            label="Supporting evidence"
            description={`Images and documents, up to ${MAX_REPORT_FILES} files and 20 MB each. Evidence is private to this task report.`}
          >
            <label className="border-border-subtle bg-surface-muted focus-within:shadow-focus-ring rounded-control text-body-sm flex min-h-12 cursor-pointer flex-wrap items-center gap-2 border px-3 py-2">
              <FileUp className="text-nav-area-marketing size-4 shrink-0" aria-hidden="true" />
              <span className="text-text-primary font-medium">Choose files</span>
              <span className="text-caption text-text-secondary">
                {files.length
                  ? `${files.length} selected · up to ${MAX_REPORT_FILES} files`
                  : `No files selected · up to ${MAX_REPORT_FILES} files`}
              </span>
              <input
                className="sr-only"
                type="file"
                multiple
                accept="image/*,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.csv,.txt,.webp,.gif"
                onChange={(event) => {
                  const selected = Array.from(event.target.files ?? [])
                  setFiles(selected)
                  setFileError(
                    selected.length > MAX_REPORT_FILES
                      ? `Attach no more than ${MAX_REPORT_FILES} files.`
                      : selected.some((file) => file.size <= 0 || file.size > MAX_FILE_BYTES)
                        ? 'Each file must be larger than 0 bytes and no larger than 20 MB.'
                        : '',
                  )
                }}
              />
            </label>
          </FormControl>
          {files.length ? (
            <ul
              className="text-caption text-text-secondary space-y-1"
              aria-label="Selected evidence"
            >
              {files.map((file) => (
                <li key={`${file.name}-${file.lastModified}`} className="break-all">
                  {file.name} · {(file.size / (1024 * 1024)).toFixed(1)} MB
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      </Dialog>
    </>
  )
}
