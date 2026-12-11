import { Children, useState, type FormEvent, type ReactNode } from 'react'
import { useForm } from '@tanstack/react-form'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate, useSearch } from '@tanstack/react-router'
import {
  BookOpen,
  CalendarClock,
  Check,
  ClipboardCheck,
  GraduationCap,
  Plus,
  Search,
  Users,
} from 'lucide-react'

import { authSessionQueryOptions, hasPermission } from '@/shared/auth/session'
import { presentError } from '@/shared/errors'
import { useToast } from '@/shared/feedback/use-toast'
import { Alert } from '@/shared/ui/alert'
import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'
import { CreationFlowActions, CreationFlowStepper } from '@/shared/ui/creation-flow'
import { DatePickerField } from '@/shared/ui/date-picker-field'
import { Dialog } from '@/shared/ui/dialog'
import { DropdownSelect } from '@/shared/ui/dropdown-select'
import { EmptyState, SectionErrorState, Skeleton } from '@/shared/ui/feedback-states'
import { FormControl, TextArea, TextInput } from '@/shared/ui/form-control'
import { FormSection } from '@/shared/ui/form-section'
import { PageLayout } from '@/shared/ui/page-layout'
import { StatusChip, type StatusTone } from '@/shared/ui/status-chip'
import { TimePickerField } from '@/shared/ui/time-picker-field'
import { playbookQueries } from '../features/playbooks/playbooks.queries'
import {
  coachingApi,
  COACHING_SESSION_STATUSES,
  COACHING_SESSION_TYPES,
  COACHING_SKILL_AREAS,
} from '../features/coaching/coaching.api'
import { coachingKeys, coachingQueries } from '../features/coaching/coaching.queries'
import type { MarketingCoachingSearch } from '../features/coaching/coaching.search'

const SESSION_STEPS = [
  {
    id: 'session',
    label: 'Session details',
    compactLabel: 'Session',
    title: 'Set up the session',
    detail: 'Choose the session type, focus, and team member.',
  },
  {
    id: 'schedule',
    label: 'Schedule',
    compactLabel: 'Schedule',
    title: 'Choose a time',
    detail: 'Set the date and add any preparation notes.',
  },
] as const

function dateValue(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

function isoWeek(date: Date) {
  const value = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()))
  value.setUTCDate(value.getUTCDate() + 4 - (value.getUTCDay() || 7))
  const yearStart = new Date(Date.UTC(value.getUTCFullYear(), 0, 1))
  const week = Math.ceil(((value.getTime() - yearStart.getTime()) / 86400000 + 1) / 7)
  return `${value.getUTCFullYear()}-W${String(week).padStart(2, '0')}`
}

function periodBounds(period: MarketingCoachingSearch['period']) {
  const now = new Date()
  let start = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  let end: Date
  if (period === 'week') {
    const day = start.getDay()
    start.setDate(start.getDate() - (day === 0 ? 6 : day - 1))
    end = new Date(start)
    end.setDate(end.getDate() + 6)
  } else if (period === 'month') {
    start = new Date(now.getFullYear(), now.getMonth(), 1)
    end = new Date(now.getFullYear(), now.getMonth() + 1, 0)
  } else {
    const quarterStartMonth = Math.floor(now.getMonth() / 3) * 3
    start = new Date(now.getFullYear(), quarterStartMonth, 1)
    end = new Date(now.getFullYear(), quarterStartMonth + 3, 0)
  }
  const endOfDay = new Date(
    end.getFullYear(),
    end.getMonth(),
    end.getDate(),
    23,
    59,
    59,
    999,
  ).toISOString()
  const matrixPeriod =
    period === 'week'
      ? isoWeek(now)
      : period === 'month'
        ? `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
        : `${now.getFullYear()}-Q${Math.floor(now.getMonth() / 3) + 1}`
  return { start: dateValue(start), end: endOfDay, matrixPeriod }
}

function sessionTone(status: string): StatusTone {
  if (status === 'completed') return 'success'
  if (status === 'scheduled') return 'info'
  return 'neutral'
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

function ScheduleSessionDialog({
  staff,
  saving,
  error,
  onClose,
  onCreate,
}: {
  staff: Array<{ id: number; full_name: string; designation: string; branch_name: string | null }>
  saving: boolean
  error: string
  onClose: () => void
  onCreate: (input: {
    employee_id: number | null
    session_type: string
    focus: string
    scheduled_at: string
    status: 'scheduled'
    notes: string
  }) => Promise<void>
}) {
  const [step, setStep] = useState(0)
  const [validation, setValidation] = useState<Record<string, string>>({})
  const form = useForm({
    defaultValues: {
      employee_id: 0,
      session_type: 'one_on_one',
      focus: '',
      session_date: dateValue(new Date()),
      session_time: '09:00',
      notes: '',
    },
    onSubmit: async ({ value }) => {
      if (!value.focus.trim()) {
        setValidation({ focus: 'Describe the coaching focus.' })
        return
      }
      if (step === 0) {
        setValidation({})
        setStep(1)
        return
      }
      const errors: Record<string, string> = {}
      if (!value.session_date) errors.session_date = 'Choose a session date.'
      if (!value.session_time) errors.session_time = 'Choose a session time.'
      if (Object.keys(errors).length) {
        setValidation(errors)
        return
      }
      setValidation({})
      const localScheduledAt = new Date(`${value.session_date}T${value.session_time}:00`)
      await onCreate({
        employee_id: value.employee_id || null,
        session_type: value.session_type,
        focus: value.focus.trim(),
        scheduled_at: localScheduledAt.toISOString(),
        status: 'scheduled',
        notes: value.notes.trim(),
      })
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
      title="Schedule coaching"
      description="Record a focused coaching session for an individual or the team."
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
                setValidation({})
                setStep(0)
              }}
            >
              Back
            </Button>
          ) : null}
          <Button type="submit" form="coaching-session-form" isLoading={saving}>
            {step === 0 ? 'Continue' : 'Schedule session'}
          </Button>
        </CreationFlowActions>
      }
    >
      <form id="coaching-session-form" noValidate onSubmit={submit} className="space-y-4">
        <CreationFlowStepper
          steps={SESSION_STEPS}
          currentStep={step}
          maxSelectableStep={step}
          onStepSelect={(next) => {
            if (next <= step) {
              setValidation({})
              setStep(next)
            }
          }}
          ariaLabel="Coaching session setup"
          variant="horizontal"
          eyebrow="Session setup"
        />
        {step === 0 ? (
          <FormSection className="space-y-4">
            {error ? (
              <Alert tone="danger" role="alert" title="Session was not scheduled">
                {error} Your entries are still here.
              </Alert>
            ) : null}
            <div className="tablet:grid-cols-2 grid gap-4">
              <form.Field name="session_type">
                {(field) => (
                  <FormControl id="coaching-type" label="Session type" required>
                    <DropdownSelect
                      value={field.state.value}
                      options={[...COACHING_SESSION_TYPES]}
                      onChange={field.handleChange}
                    />
                  </FormControl>
                )}
              </form.Field>
              <form.Field name="employee_id">
                {(field) => (
                  <FormControl
                    id="coaching-employee"
                    label="Team member"
                    description="Leave unassigned for a group session."
                  >
                    <DropdownSelect
                      value={field.state.value ? String(field.state.value) : ''}
                      options={[
                        { value: '', label: 'Group / team session' },
                        ...staff.map((member) => ({
                          value: String(member.id),
                          label: `${member.full_name}${member.designation ? ` · ${member.designation}` : ''}`,
                        })),
                      ]}
                      onChange={(value) => field.handleChange(Number(value) || 0)}
                      aria-label="Select team member"
                    />
                  </FormControl>
                )}
              </form.Field>
            </div>
            <form.Field name="focus">
              {(field) => (
                <FormControl
                  id="coaching-focus"
                  label="Coaching focus"
                  required
                  error={validation.focus}
                >
                  <TextInput
                    value={field.state.value}
                    maxLength={255}
                    onBlur={field.handleBlur}
                    onChange={(event) => {
                      field.handleChange(event.target.value)
                      if (validation.focus) setValidation((current) => ({ ...current, focus: '' }))
                    }}
                    placeholder="e.g. Discovery questions and qualification"
                  />
                </FormControl>
              )}
            </form.Field>
          </FormSection>
        ) : (
          <FormSection className="space-y-4">
            {error ? (
              <Alert tone="danger" role="alert" title="Session was not scheduled">
                {error} Your entries are still here.
              </Alert>
            ) : null}
            <div className="tablet:grid-cols-2 grid gap-4">
              <form.Field name="session_date">
                {(field) => (
                  <FormControl
                    id="coaching-date"
                    label="Session date"
                    required
                    error={validation.session_date}
                  >
                    <DatePickerField
                      value={field.state.value}
                      onValueChange={(value) => {
                        field.handleChange(value)
                        if (validation.session_date)
                          setValidation((current) => ({ ...current, session_date: '' }))
                      }}
                      id="coaching-date-picker"
                    />
                  </FormControl>
                )}
              </form.Field>
              <form.Field name="session_time">
                {(field) => (
                  <FormControl
                    id="coaching-time"
                    label="Session time"
                    required
                    error={validation.session_time}
                  >
                    <TimePickerField
                      value={field.state.value}
                      onValueChange={(value) => {
                        field.handleChange(value)
                        if (validation.session_time)
                          setValidation((current) => ({ ...current, session_time: '' }))
                      }}
                      id="coaching-time-picker"
                    />
                  </FormControl>
                )}
              </form.Field>
            </div>
            <form.Field name="notes">
              {(field) => (
                <FormControl id="coaching-notes" label="Preparation notes">
                  <TextArea
                    rows={4}
                    maxLength={4000}
                    value={field.state.value}
                    onBlur={field.handleBlur}
                    onChange={(event) => field.handleChange(event.target.value)}
                    placeholder="Optional context for the session"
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

function ScoreDialog({
  staff,
  saving,
  error,
  onClose,
  onSave,
}: {
  staff: Array<{ id: number; full_name: string; designation: string; branch_name: string | null }>
  saving: boolean
  error: string
  onClose: () => void
  onSave: (input: {
    employee_id: number
    skill_area: string
    score: number
    period: string
  }) => Promise<void>
}) {
  const [validation, setValidation] = useState<Record<string, string>>({})
  const form = useForm({
    defaultValues: { employee_id: 0, skill_area: 'discovery', score: '' as number | '' },
    onSubmit: async ({ value }) => {
      const errors: Record<string, string> = {}
      if (!value.employee_id) errors.employee_id = 'Choose a team member.'
      if (
        typeof value.score !== 'number' ||
        !Number.isInteger(value.score) ||
        value.score < 0 ||
        value.score > 100
      )
        errors.score = 'Enter a whole number from 0 to 100.'
      if (Object.keys(errors).length) return setValidation(errors)
      setValidation({})
      await onSave({
        employee_id: value.employee_id,
        skill_area: value.skill_area,
        score: value.score as number,
        period: isoWeek(new Date()),
      })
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
      title="Record skill score"
      description={`Scores are recorded for the current week (${isoWeek(new Date())}).`}
      size="md"
      fitContent
      compactOnMobile
      dismissDisabled={saving}
      footer={
        <>
          <Button variant="outline" disabled={saving} onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="coaching-score-form" isLoading={saving}>
            Save score
          </Button>
        </>
      }
    >
      <form id="coaching-score-form" noValidate onSubmit={submit} className="space-y-4">
        <FormSection className="space-y-4">
          {error ? (
            <Alert tone="danger" role="alert" title="Score was not saved">
              {error} Your entries are still here.
            </Alert>
          ) : null}
          <form.Field name="employee_id">
            {(field) => (
              <FormControl
                id="score-employee"
                label="Team member"
                required
                error={validation.employee_id}
              >
                <DropdownSelect
                  value={field.state.value ? String(field.state.value) : ''}
                  options={[
                    { value: '', label: 'Choose a team member' },
                    ...staff.map((member) => ({
                      value: String(member.id),
                      label: member.full_name,
                    })),
                  ]}
                  onChange={(value) => {
                    field.handleChange(Number(value) || 0)
                    if (validation.employee_id)
                      setValidation((current) => ({ ...current, employee_id: '' }))
                  }}
                />
              </FormControl>
            )}
          </form.Field>
          <div className="tablet:grid-cols-2 grid gap-4">
            <form.Field name="skill_area">
              {(field) => (
                <FormControl id="score-skill" label="Skill area" required>
                  <DropdownSelect
                    value={field.state.value}
                    options={[...COACHING_SKILL_AREAS]}
                    onChange={field.handleChange}
                  />
                </FormControl>
              )}
            </form.Field>
            <form.Field name="score">
              {(field) => (
                <FormControl
                  id="score-value"
                  label="Score"
                  required
                  description="Use a whole number from 0 to 100."
                  error={validation.score}
                >
                  <TextInput
                    type="number"
                    min={0}
                    max={100}
                    step={1}
                    value={field.state.value}
                    onBlur={field.handleBlur}
                    onChange={(event) => {
                      const value = event.target.value
                      field.handleChange(value === '' ? '' : Number(value))
                      if (validation.score) setValidation((current) => ({ ...current, score: '' }))
                    }}
                  />
                </FormControl>
              )}
            </form.Field>
          </div>
        </FormSection>
      </form>
    </Dialog>
  )
}

function DrillDialog({
  saving,
  error,
  onClose,
  onSave,
}: {
  saving: boolean
  error: string
  onClose: () => void
  onSave: (input: {
    title: string
    description: string
    division: string
    duration_minutes: number
  }) => Promise<void>
}) {
  const [validation, setValidation] = useState<Record<string, string>>({})
  const form = useForm({
    defaultValues: { title: '', description: '', division: '', duration_minutes: 15 },
    onSubmit: async ({ value }) => {
      const errors: Record<string, string> = {}
      if (!value.title.trim()) errors.title = 'Enter a title for the role-play drill.'
      if (
        !Number.isInteger(value.duration_minutes) ||
        value.duration_minutes < 1 ||
        value.duration_minutes > 240
      )
        errors.duration_minutes = 'Choose a duration from 1 to 240 minutes.'
      if (Object.keys(errors).length) return setValidation(errors)
      setValidation({})
      await onSave({ ...value, title: value.title.trim(), description: value.description.trim() })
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
      title="Add role-play drill"
      description="Create an active practice scenario for the coaching team."
      size="md"
      fitContent
      compactOnMobile
      dismissDisabled={saving}
      footer={
        <>
          <Button variant="outline" disabled={saving} onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="coaching-drill-form" isLoading={saving}>
            Add drill
          </Button>
        </>
      }
    >
      <form id="coaching-drill-form" noValidate onSubmit={submit} className="space-y-4">
        <FormSection className="space-y-4">
          {error ? (
            <Alert tone="danger" role="alert" title="Drill was not saved">
              {error} Your entries are still here.
            </Alert>
          ) : null}
          <form.Field name="title">
            {(field) => (
              <FormControl id="drill-title" label="Drill title" required error={validation.title}>
                <TextInput
                  value={field.state.value}
                  maxLength={255}
                  onBlur={field.handleBlur}
                  onChange={(event) => {
                    field.handleChange(event.target.value)
                    if (validation.title) setValidation((current) => ({ ...current, title: '' }))
                  }}
                />
              </FormControl>
            )}
          </form.Field>
          <form.Field name="description">
            {(field) => (
              <FormControl id="drill-description" label="Scenario">
                <TextArea
                  rows={3}
                  value={field.state.value}
                  onBlur={field.handleBlur}
                  onChange={(event) => field.handleChange(event.target.value)}
                />
              </FormControl>
            )}
          </form.Field>
          <div className="tablet:grid-cols-2 grid gap-4">
            <form.Field name="division">
              {(field) => (
                <FormControl id="drill-division" label="Division">
                  <DropdownSelect
                    value={field.state.value}
                    options={[
                      { value: '', label: 'All divisions' },
                      { value: 'real_estate', label: 'Real Estate' },
                      { value: 'engineering', label: 'Engineering' },
                      { value: 'surveying', label: 'Land Surveying' },
                      { value: 'benji', label: 'Benji' },
                      { value: 'ict', label: 'ICT / Tech' },
                      { value: 'agriculture', label: 'Agriculture' },
                    ]}
                    onChange={field.handleChange}
                  />
                </FormControl>
              )}
            </form.Field>
            <form.Field name="duration_minutes">
              {(field) => (
                <FormControl
                  id="drill-duration"
                  label="Duration (minutes)"
                  required
                  error={validation.duration_minutes}
                >
                  <TextInput
                    type="number"
                    min={1}
                    max={240}
                    step={1}
                    value={field.state.value}
                    onBlur={field.handleBlur}
                    onChange={(event) => {
                      field.handleChange(Number(event.target.value))
                      if (validation.duration_minutes)
                        setValidation((current) => ({ ...current, duration_minutes: '' }))
                    }}
                  />
                </FormControl>
              )}
            </form.Field>
          </div>
        </FormSection>
      </form>
    </Dialog>
  )
}

function MetricCard({
  label,
  value,
  note,
  icon,
}: {
  label: string
  value: string
  note: string
  icon: ReactNode
}) {
  return (
    <Card className="phone:p-4 flex min-w-0 items-start gap-2.5 p-3">
      <span className="bg-primary-subtle text-primary rounded-control phone:size-10 flex size-9 shrink-0 items-center justify-center">
        {icon}
      </span>
      <div className="min-w-0">
        <p className="text-caption text-text-secondary leading-snug">{label}</p>
        <p className="text-h2 text-text-primary mt-1 font-semibold tabular-nums">{value}</p>
        <p className="text-caption text-text-muted mt-1 line-clamp-2">{note}</p>
      </div>
    </Card>
  )
}

export function MarketingCoachingPage() {
  const search = useSearch({ from: '/_protected/marketing/coaching' }) as MarketingCoachingSearch
  const navigate = useNavigate()
  const client = useQueryClient()
  const toast = useToast()
  const sessionQuery = useQuery(authSessionQueryOptions())
  const session = sessionQuery.data
  const userId = session?.user.id ?? 0
  const employeeId = session?.employee.employee_id ?? ''
  const canList = Boolean(
    session && hasPermission(session.permissions, 'marketing_campaigns', 'list'),
  )
  const canCreate = Boolean(
    session && hasPermission(session.permissions, 'marketing_campaigns', 'create'),
  )
  const canUpdate = Boolean(
    session && hasPermission(session.permissions, 'marketing_campaigns', 'update'),
  )
  const canViewMaterials = Boolean(
    session && hasPermission(session.permissions, 'revenue_execution', 'view'),
  )
  const [sessionOpen, setSessionOpen] = useState(false)
  const [scoreOpen, setScoreOpen] = useState(false)
  const [drillOpen, setDrillOpen] = useState(false)
  const [pendingSessionAction, setPendingSessionAction] = useState<{
    id: number
    employeeName: string
    status: 'completed' | 'cancelled'
  } | null>(null)
  const [qDraftState, setQDraftState] = useState({ routeQuery: search.q, value: search.q })
  const qDraft = qDraftState.routeQuery === search.q ? qDraftState.value : search.q
  const bounds = periodBounds(search.period)
  const sessionParams = {
    employeeId: '',
    status: search.status === 'all' ? '' : search.status,
    periodStart: bounds.start,
    periodEnd: bounds.end,
  }
  const sessionsQuery = useQuery({
    ...coachingQueries.sessions(userId, employeeId, sessionParams),
    enabled: canList && search.view === 'sessions',
  })
  const kpisQuery = useQuery({
    ...coachingQueries.kpis(userId, employeeId, bounds.matrixPeriod),
    enabled: canList,
  })
  const skillsQuery = useQuery({
    ...coachingQueries.skills(userId, employeeId, bounds.matrixPeriod),
    enabled: canList && search.view === 'skills',
  })
  const drillsQuery = useQuery({
    ...coachingQueries.drills(userId, employeeId),
    enabled: canList && search.view === 'drills',
  })
  const staffQuery = useQuery({ ...coachingQueries.staff(userId, employeeId), enabled: canList })
  const materialsQuery = useQuery({
    ...playbookQueries.list(userId, employeeId, {
      search: '',
      division: 'all',
      stage: 'all',
      persona: 'all',
      status: 'active',
    }),
    enabled: canList && canViewMaterials && search.view === 'materials',
  })
  const staff = staffQuery.data ?? []
  const sessions = (sessionsQuery.data ?? []).filter(
    (item) =>
      !search.q ||
      `${item.employee_name} ${item.focus} ${item.session_type_display}`
        .toLowerCase()
        .includes(search.q.toLowerCase()),
  )
  const sessionListKeys = coachingKeys.sessionsList(userId, employeeId)
  function updateSearch(partial: Partial<MarketingCoachingSearch>) {
    void navigate({
      to: '/marketing/coaching',
      search: (previous: MarketingCoachingSearch) => ({ ...previous, ...partial }),
    })
  }
  const scheduleMutation = useMutation({
    mutationFn: coachingApi.createSession,
    onSuccess: async (created) => {
      await client.invalidateQueries({ queryKey: sessionListKeys })
      await client.invalidateQueries({
        queryKey: coachingKeys.kpis(userId, employeeId, bounds.matrixPeriod),
      })
      setSessionOpen(false)
      toast.showToast({
        title: 'Coaching session scheduled',
        description: `${created.session_type_display} was added to the team calendar.`,
        tone: 'success',
      })
    },
  })
  const updateSessionMutation = useMutation({
    mutationFn: ({ id, status }: { id: number; status: 'completed' | 'cancelled' }) =>
      coachingApi.updateSession(id, { status }),
    onSuccess: async (updated) => {
      await client.invalidateQueries({ queryKey: sessionListKeys })
      await client.invalidateQueries({
        queryKey: coachingKeys.kpis(userId, employeeId, bounds.matrixPeriod),
      })
      toast.showToast({
        title: 'Session updated',
        description: `Session marked ${updated.status_display.toLowerCase()}.`,
        tone: 'success',
      })
      setPendingSessionAction(null)
    },
  })
  const scoreMutation = useMutation({
    mutationFn: coachingApi.recordScore,
    onSuccess: async () => {
      await client.invalidateQueries({
        queryKey: coachingKeys.skills(userId, employeeId, bounds.matrixPeriod),
      })
      setScoreOpen(false)
      toast.showToast({
        title: 'Skill score saved',
        description: 'The current period skill matrix has been updated.',
        tone: 'success',
      })
    },
  })
  const drillMutation = useMutation({
    mutationFn: coachingApi.createDrill,
    onSuccess: async (created) => {
      await client.invalidateQueries({ queryKey: coachingKeys.drills(userId, employeeId) })
      await client.invalidateQueries({
        queryKey: coachingKeys.kpis(userId, employeeId, bounds.matrixPeriod),
      })
      setDrillOpen(false)
      toast.showToast({
        title: 'Role-play drill added',
        description: `${created.title} is available for practice.`,
        tone: 'success',
      })
    },
  })

  function openScheduleDialog() {
    scheduleMutation.reset()
    setSessionOpen(true)
  }

  function openScoreDialog() {
    scoreMutation.reset()
    setScoreOpen(true)
  }

  function openDrillDialog() {
    drillMutation.reset()
    setDrillOpen(true)
  }

  if (!sessionQuery.isPending && !canList)
    return (
      <PageLayout
        title="Coaching"
        leading={<GraduationCap className="text-nav-area-marketing size-5" aria-hidden="true" />}
      >
        <Card>
          <EmptyState
            title="Coaching access required"
            description="Your account does not have permission to review coaching records in this scope."
          />
        </Card>
      </PageLayout>
    )

  const periodLabel =
    search.period === 'week'
      ? 'This week'
      : search.period === 'month'
        ? 'This month'
        : 'This quarter'
  const kpis = kpisQuery.data
  const statusOptions = [{ value: 'all', label: 'All statuses' }, ...COACHING_SESSION_STATUSES]
  return (
    <PageLayout
      title="Coaching"
      actionsInline
      leading={<GraduationCap className="text-nav-area-marketing size-5" aria-hidden="true" />}
      actions={
        canCreate && search.view === 'sessions' ? (
          <Button
            aria-label="Schedule coaching"
            onClick={openScheduleDialog}
            className="max-[480px]:min-h-9 max-[480px]:px-3 max-[361px]:size-9 max-[361px]:px-0"
          >
            <Plus className="size-4" aria-hidden="true" />
            <span className="max-[480px]:hidden">Schedule coaching</span>
            <span aria-hidden="true" className="hidden min-[361px]:max-[480px]:inline">
              Schedule
            </span>
          </Button>
        ) : canCreate && search.view === 'skills' ? (
          <Button
            aria-label="Record skill score"
            onClick={openScoreDialog}
            className="max-[480px]:min-h-9 max-[480px]:px-3 max-[361px]:size-9 max-[361px]:px-0"
          >
            <Plus className="size-4" aria-hidden="true" />
            <span className="max-[480px]:hidden">Record score</span>
            <span aria-hidden="true" className="hidden min-[361px]:max-[480px]:inline">
              Score
            </span>
          </Button>
        ) : canCreate && search.view === 'drills' ? (
          <Button
            aria-label="Add role-play drill"
            onClick={openDrillDialog}
            className="max-[480px]:min-h-9 max-[480px]:px-3 max-[361px]:size-9 max-[361px]:px-0"
          >
            <Plus className="size-4" aria-hidden="true" />
            <span className="max-[480px]:hidden">Add drill</span>
            <span aria-hidden="true" className="hidden min-[361px]:max-[480px]:inline">
              Drill
            </span>
          </Button>
        ) : null
      }
    >
      <div className="space-y-5">
        <Card className="phone:p-3 p-2">
          <div
            className="bg-surface-muted rounded-control grid grid-cols-4 gap-1 p-1"
            role="tablist"
            aria-label="Coaching workspace"
          >
            {[
              ['sessions', 'Sessions', 'Coaching sessions'],
              ['skills', 'Skills', 'Skill matrix'],
              ['materials', 'Materials', 'Sales materials'],
              ['drills', 'Drills', 'Role-play drills'],
            ].map(([value, label, accessibleLabel]) => (
              <button
                key={value}
                type="button"
                role="tab"
                id={`coaching-tab-${value}`}
                aria-label={accessibleLabel}
                aria-controls={search.view === value ? `coaching-panel-${value}` : undefined}
                aria-selected={search.view === value}
                className={`rounded-control text-caption phone:text-body-sm phone:px-2 min-h-10 min-w-0 px-1 text-center leading-tight font-semibold transition-colors ${search.view === value ? 'bg-surface text-primary shadow-elevation-sm' : 'text-text-secondary hover:bg-surface/70'}`}
                onClick={() => updateSearch({ view: value as MarketingCoachingSearch['view'] })}
              >
                {label}
              </button>
            ))}
          </div>
        </Card>
        <div className="desktop:grid-cols-4 grid grid-cols-2 gap-3 max-[359px]:grid-cols-1">
          {kpisQuery.isPending ? (
            Array.from({ length: 4 }, (_, index) => <Skeleton key={index} className="h-28" />)
          ) : kpisQuery.isError && !kpis ? (
            <Card className="tablet:col-span-2 desktop:col-span-4">
              <RetryError
                title="Coaching metrics could not load"
                message={presentError(kpisQuery.error, 'page-load').message}
                onRetry={() => void kpisQuery.refetch()}
              />
            </Card>
          ) : (
            <>
              <MetricCard
                label="Weekly 1:1 coverage"
                value={`${kpis?.weekly_1on1_coverage_pct ?? 0}%`}
                note={`${kpis?.active_employee_count ?? 0} active team members`}
                icon={<Users className="size-5" aria-hidden="true" />}
              />
              <MetricCard
                label="Call reviews"
                value={String(kpis?.call_reviews_count ?? 0)}
                note="Recorded review sessions"
                icon={<ClipboardCheck className="size-5" aria-hidden="true" />}
              />
              <MetricCard
                label="Role-play completion"
                value={`${kpis?.roleplay_completion_pct ?? 0}%`}
                note="Completed sessions this week"
                icon={<Check className="size-5" aria-hidden="true" />}
              />
              <MetricCard
                label="Team at skill benchmark"
                value={String(kpis?.team_members_at_skill_benchmark ?? 0)}
                note="All five skill areas scored 70+"
                icon={<GraduationCap className="size-5" aria-hidden="true" />}
              />
            </>
          )}
        </div>
        {search.view === 'sessions' ? (
          <div
            id="coaching-panel-sessions"
            role="tabpanel"
            aria-labelledby="coaching-tab-sessions"
            tabIndex={0}
            className="space-y-5"
          >
            <Card className="space-y-4">
              <div className="tablet:grid-cols-[minmax(16rem,1.4fr)_minmax(11rem,.8fr)_minmax(11rem,.8fr)] grid gap-4">
                <FormControl id="coaching-search" label="Search sessions">
                  <div className="relative">
                    <Search
                      className="text-text-muted absolute top-1/2 left-3 size-4 -translate-y-1/2"
                      aria-hidden="true"
                    />
                    <TextInput
                      className="pl-9"
                      value={qDraft}
                      onChange={(event) => {
                        setQDraftState({ routeQuery: search.q, value: event.target.value })
                        if (!event.target.value) updateSearch({ q: '' })
                      }}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter') updateSearch({ q: qDraft.trim() })
                      }}
                      placeholder="Team member, focus, or type"
                    />
                  </div>
                </FormControl>
                <FormControl id="coaching-status" label="Status">
                  <DropdownSelect
                    value={search.status}
                    options={statusOptions}
                    onChange={(value) =>
                      updateSearch({ status: value as MarketingCoachingSearch['status'] })
                    }
                  />
                </FormControl>
                <FormControl id="coaching-period" label="Period">
                  <DropdownSelect
                    value={search.period}
                    options={[
                      { value: 'week', label: 'This week' },
                      { value: 'month', label: 'This month' },
                      { value: 'quarter', label: 'This quarter' },
                    ]}
                    onChange={(value) =>
                      updateSearch({ period: value as MarketingCoachingSearch['period'] })
                    }
                  />
                </FormControl>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <MarketingStatusChip tone="info">
                  {sessions.length} sessions · {periodLabel}
                </MarketingStatusChip>
                <Button
                  variant="outline"
                  size="sm"
                  leadingIcon={<Search className="size-4" aria-hidden="true" />}
                  onClick={() => updateSearch({ q: qDraft.trim() })}
                >
                  Search
                </Button>
                {search.q || search.status !== 'all' || search.period !== 'week' ? (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setQDraftState({ routeQuery: '', value: '' })
                      updateSearch({ q: '', status: 'all', period: 'week' })
                    }}
                  >
                    Clear filters
                  </Button>
                ) : null}
              </div>
            </Card>
            {sessionsQuery.isError && !sessionsQuery.data ? (
              <RetryError
                title="Coaching sessions could not load"
                message={presentError(sessionsQuery.error, 'page-load').message}
                onRetry={() => void sessionsQuery.refetch()}
              />
            ) : null}
            {sessionsQuery.isError && sessionsQuery.data ? (
              <RetryError
                compact
                title="Session refresh failed"
                message="Showing the last loaded coaching schedule."
                onRetry={() => void sessionsQuery.refetch()}
              />
            ) : null}
            <Card className="space-y-4">
              <div className="flex min-w-0 flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-overline text-primary font-semibold">{periodLabel}</p>
                  <h2 className="text-h2 text-text-primary mt-1 font-semibold">
                    Coaching schedule
                  </h2>
                  <p className="text-body-sm text-text-secondary mt-1">
                    Scheduled sessions, call reviews, and role-play practice.
                  </p>
                </div>
              </div>
              {sessionsQuery.isPending ? (
                <div className="space-y-3">
                  {Array.from({ length: 3 }, (_, index) => (
                    <Skeleton key={index} className="h-24" />
                  ))}
                </div>
              ) : sessions.length === 0 ? (
                <EmptyState
                  title={
                    search.q || search.status !== 'all'
                      ? 'No sessions match these filters'
                      : 'No coaching sessions in this period'
                  }
                  description={
                    canCreate
                      ? 'Schedule a focused session to support the team’s development.'
                      : 'Coaching sessions will appear here when scheduled in your permitted scope.'
                  }
                />
              ) : (
                <div className="space-y-3">
                  {sessions.map((item) => (
                    <article
                      key={item.id}
                      className="rounded-surface border-border-subtle bg-surface shadow-elevation-sm phone:p-4 min-w-0 space-y-3 border p-3"
                    >
                      <div className="min-w-0">
                        <div className="flex min-w-0 flex-wrap items-start justify-between gap-2">
                          <h3 className="text-body-md text-text-primary min-w-0 font-semibold break-words">
                            {item.employee_name || 'Team session'}
                          </h3>
                          <MarketingStatusChip tone={sessionTone(item.status)}>
                            {item.status_display}
                          </MarketingStatusChip>
                        </div>
                        <p className="text-caption text-text-secondary mt-1.5">
                          {item.session_type_display}
                        </p>
                        <div className="bg-surface-muted/35 rounded-control mt-3 p-3">
                          <p className="text-overline text-text-muted font-semibold">
                            Session focus
                          </p>
                          <p className="text-body-sm text-text-primary mt-1 whitespace-pre-wrap">
                            {item.focus || 'No focus recorded'}
                          </p>
                        </div>
                        {item.notes ? (
                          <div className="mt-3">
                            <p className="text-overline text-text-muted font-semibold">
                              Preparation notes
                            </p>
                            <p className="text-caption text-text-secondary mt-1 whitespace-pre-wrap">
                              {item.notes}
                            </p>
                          </div>
                        ) : null}
                      </div>
                      <div className="border-border-subtle flex min-w-0 flex-wrap items-center justify-between gap-3 border-t pt-3">
                        <span className="rounded-control bg-surface-muted/50 text-body-sm text-text-secondary inline-flex items-center gap-2 px-3 py-2">
                          <CalendarClock
                            className="text-primary size-4 shrink-0"
                            aria-hidden="true"
                          />
                          {item.scheduled_at
                            ? new Intl.DateTimeFormat(undefined, {
                                dateStyle: 'medium',
                                timeStyle: 'short',
                              }).format(new Date(item.scheduled_at))
                            : 'Time not recorded'}
                        </span>
                        {canUpdate && item.status === 'scheduled' ? (
                          <div className="flex flex-wrap gap-2">
                            <Button
                              variant="outline"
                              size="sm"
                              disabled={updateSessionMutation.isPending}
                              onClick={() => {
                                updateSessionMutation.reset()
                                setPendingSessionAction({
                                  id: item.id,
                                  employeeName: item.employee_name || 'Team session',
                                  status: 'completed',
                                })
                              }}
                            >
                              Mark complete
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              disabled={updateSessionMutation.isPending}
                              onClick={() => {
                                updateSessionMutation.reset()
                                setPendingSessionAction({
                                  id: item.id,
                                  employeeName: item.employee_name || 'Team session',
                                  status: 'cancelled',
                                })
                              }}
                            >
                              Cancel
                            </Button>
                          </div>
                        ) : null}
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </Card>
          </div>
        ) : null}
        {search.view === 'skills' ? (
          <div
            id="coaching-panel-skills"
            role="tabpanel"
            aria-labelledby="coaching-tab-skills"
            tabIndex={0}
          >
            <Card className="min-w-0 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-overline text-primary font-semibold">{bounds.matrixPeriod}</p>
                  <h2 className="text-h2 text-text-primary mt-1 font-semibold">Skill matrix</h2>
                  <p className="text-body-sm text-text-secondary mt-1">
                    Recorded skill scores from coaching reviews.
                  </p>
                </div>
              </div>
              {skillsQuery.isError && !skillsQuery.data ? (
                <RetryError
                  compact
                  title="Skill scores could not load"
                  message={presentError(skillsQuery.error, 'page-load').message}
                  onRetry={() => void skillsQuery.refetch()}
                />
              ) : skillsQuery.isPending ? (
                <Skeleton className="h-36" />
              ) : skillsQuery.data?.length ? (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[34rem] text-left">
                    <thead>
                      <tr className="border-border-subtle text-caption text-text-muted border-b">
                        <th className="py-2 pr-3 font-medium">Team member</th>
                        {COACHING_SKILL_AREAS.map((skill) => (
                          <th key={skill.value} className="px-2 py-2 text-center font-medium">
                            {skill.label}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {skillsQuery.data.map((row) => (
                        <tr
                          key={row.employee_id ?? row.employee_name}
                          className="border-border-subtle border-b last:border-b-0"
                        >
                          <th className="text-body-sm text-text-primary py-3 pr-3 font-medium">
                            {row.employee_name || 'Team member'}
                          </th>
                          {COACHING_SKILL_AREAS.map((skill) => (
                            <td
                              key={skill.value}
                              className="text-body-sm text-text-secondary px-2 py-3 text-center tabular-nums"
                            >
                              {row.scores[skill.value] ?? '—'}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <EmptyState
                  title="No skill scores recorded"
                  description={
                    canCreate
                      ? 'Record a score after a coaching review to build the team matrix.'
                      : 'Skill scores will appear here when recorded.'
                  }
                />
              )}
            </Card>
          </div>
        ) : null}
        {search.view === 'materials' ? (
          <div
            id="coaching-panel-materials"
            role="tabpanel"
            aria-labelledby="coaching-tab-materials"
            tabIndex={0}
          >
            <Card className="space-y-4">
              <div className="flex min-w-0 flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-overline text-primary font-semibold">Sales enablement</p>
                  <h2 className="text-h2 text-text-primary mt-1 font-semibold">Materials</h2>
                  <p className="text-body-sm text-text-secondary mt-1">
                    Active conversation guides for coaching and practice.
                  </p>
                </div>
                {canViewMaterials ? (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => void navigate({ to: '/marketing/playbooks' })}
                    leadingIcon={<BookOpen className="size-4" aria-hidden="true" />}
                  >
                    Manage playbooks
                  </Button>
                ) : null}
              </div>
              {!canViewMaterials ? (
                <EmptyState
                  title="Sales materials access required"
                  description="Your account can see coaching but does not have permission to view the sales playbook library."
                />
              ) : materialsQuery.isError && !materialsQuery.data ? (
                <RetryError
                  title="Sales materials could not load"
                  message={presentError(materialsQuery.error, 'page-load').message}
                  onRetry={() => void materialsQuery.refetch()}
                />
              ) : materialsQuery.isPending ? (
                <div className="space-y-3">
                  <Skeleton className="h-24" />
                  <Skeleton className="h-24" />
                </div>
              ) : materialsQuery.data?.playbooks.length ? (
                <ul className="divide-border-subtle divide-y">
                  {materialsQuery.data.playbooks.map((playbook) => (
                    <li
                      key={playbook.id}
                      className="flex min-w-0 flex-wrap items-start gap-3 py-4 first:pt-0 last:pb-0"
                    >
                      <span className="bg-primary-subtle text-primary rounded-control flex size-10 shrink-0 items-center justify-center">
                        <BookOpen className="size-5" aria-hidden="true" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-body-md text-text-primary font-semibold break-words">
                          {playbook.title}
                        </p>
                        <p className="text-caption text-text-secondary mt-1">
                          {playbook.division_display} · {playbook.stage_display} ·{' '}
                          {playbook.persona_display}
                        </p>
                        {playbook.objective ? (
                          <p className="text-body-sm text-text-secondary mt-2 break-words">
                            {playbook.objective}
                          </p>
                        ) : null}
                        {playbook.branch_name ? (
                          <p className="text-caption text-text-muted mt-2">
                            {playbook.branch_name}
                          </p>
                        ) : null}
                      </div>
                      <MarketingStatusChip tone="success">Active</MarketingStatusChip>
                    </li>
                  ))}
                </ul>
              ) : (
                <EmptyState
                  title="No active sales materials"
                  description="Active playbooks will appear here when they are available for your scope."
                  action={
                    <Button
                      variant="outline"
                      onClick={() => void navigate({ to: '/marketing/playbooks' })}
                    >
                      Open playbooks
                    </Button>
                  }
                />
              )}
            </Card>
          </div>
        ) : null}
        {search.view === 'drills' ? (
          <div
            id="coaching-panel-drills"
            role="tabpanel"
            aria-labelledby="coaching-tab-drills"
            tabIndex={0}
          >
            <Card className="min-w-0 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-overline text-primary font-semibold">Practice</p>
                  <h2 className="text-h2 text-text-primary mt-1 font-semibold">Role-play drills</h2>
                  <p className="text-body-sm text-text-secondary mt-1">
                    Active scenarios available for structured practice.
                  </p>
                </div>
              </div>
              {drillsQuery.isError && !drillsQuery.data ? (
                <RetryError
                  compact
                  title="Role-play drills could not load"
                  message={presentError(drillsQuery.error, 'page-load').message}
                  onRetry={() => void drillsQuery.refetch()}
                />
              ) : drillsQuery.isPending ? (
                <div className="space-y-2">
                  <Skeleton className="h-20" />
                  <Skeleton className="h-20" />
                </div>
              ) : drillsQuery.data?.length ? (
                <ul className="space-y-2">
                  {drillsQuery.data.map((drill) => (
                    <li
                      key={drill.id}
                      className="rounded-control border-border-subtle flex min-w-0 items-start gap-3 border p-3"
                    >
                      <span className="bg-primary-subtle text-primary rounded-control flex size-9 shrink-0 items-center justify-center">
                        <ClipboardCheck className="size-4" aria-hidden="true" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-body-sm text-text-primary font-semibold">
                          {drill.title}
                        </p>
                        <p className="text-caption text-text-muted mt-1">
                          {drill.division_display} · {drill.duration_minutes} minutes
                        </p>
                        {drill.description ? (
                          <p className="text-body-sm text-text-secondary mt-2 whitespace-pre-wrap">
                            {drill.description}
                          </p>
                        ) : null}
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <EmptyState
                  title="No active role-play drills"
                  description={
                    canCreate
                      ? 'Add a scenario for the team to practise common sales conversations.'
                      : 'Active practice scenarios will appear here.'
                  }
                />
              )}
            </Card>
          </div>
        ) : null}
      </div>
      {pendingSessionAction ? (
        <Dialog
          open
          onOpenChange={(open) => {
            if (!open && !updateSessionMutation.isPending) setPendingSessionAction(null)
          }}
          title={
            pendingSessionAction.status === 'completed'
              ? 'Complete this coaching session?'
              : 'Cancel this coaching session?'
          }
          description={
            pendingSessionAction.status === 'completed'
              ? `This will record the session with ${pendingSessionAction.employeeName} as completed.`
              : `This will mark the session with ${pendingSessionAction.employeeName} as cancelled.`
          }
          size="sm"
          fitContent
          compactOnMobile
          dismissDisabled={updateSessionMutation.isPending}
          footer={
            <div className="flex w-full flex-wrap justify-end gap-2">
              <Button
                variant="outline"
                disabled={updateSessionMutation.isPending}
                onClick={() => setPendingSessionAction(null)}
              >
                Keep session
              </Button>
              <Button
                variant={pendingSessionAction.status === 'cancelled' ? 'danger' : 'primary'}
                isLoading={updateSessionMutation.isPending}
                onClick={() =>
                  void updateSessionMutation
                    .mutateAsync({
                      id: pendingSessionAction.id,
                      status: pendingSessionAction.status,
                    })
                    .catch(() => undefined)
                }
              >
                {pendingSessionAction.status === 'completed'
                  ? 'Confirm completion'
                  : 'Cancel session'}
              </Button>
            </div>
          }
        >
          {updateSessionMutation.isError ? (
            <Alert tone="danger" role="alert" title="Session could not be updated">
              {presentError(updateSessionMutation.error, 'form-submit').message}
            </Alert>
          ) : (
            <p className="text-body-sm text-text-secondary">
              You can review this change in the coaching schedule after it is saved.
            </p>
          )}
        </Dialog>
      ) : null}
      {sessionOpen ? (
        staffQuery.isError ? (
          <Dialog
            open
            onOpenChange={(open) => {
              if (!open) setSessionOpen(false)
            }}
            title="Schedule coaching"
            description="Team member options could not load."
            size="md"
            fitContent
            compactOnMobile
          >
            <RetryError
              title="Team member choices unavailable"
              message={presentError(staffQuery.error, 'form-submit').message}
              onRetry={() => void staffQuery.refetch()}
            />
          </Dialog>
        ) : (
          <ScheduleSessionDialog
            staff={staff}
            saving={scheduleMutation.isPending}
            error={
              scheduleMutation.isError
                ? presentError(scheduleMutation.error, 'form-submit').message
                : ''
            }
            onClose={() => setSessionOpen(false)}
            onCreate={async (input) => {
              await scheduleMutation.mutateAsync(input).catch(() => undefined)
            }}
          />
        )
      ) : null}
      {scoreOpen ? (
        <ScoreDialog
          staff={staff}
          saving={scoreMutation.isPending}
          error={
            scoreMutation.isError ? presentError(scoreMutation.error, 'form-submit').message : ''
          }
          onClose={() => setScoreOpen(false)}
          onSave={async (input) => {
            await scoreMutation.mutateAsync(input).catch(() => undefined)
          }}
        />
      ) : null}
      {drillOpen ? (
        <DrillDialog
          saving={drillMutation.isPending}
          error={
            drillMutation.isError ? presentError(drillMutation.error, 'form-submit').message : ''
          }
          onClose={() => setDrillOpen(false)}
          onSave={async (input) => {
            await drillMutation.mutateAsync(input).catch(() => undefined)
          }}
        />
      ) : null}
    </PageLayout>
  )
}
