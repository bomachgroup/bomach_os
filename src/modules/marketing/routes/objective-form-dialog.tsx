import { useState, type FormEvent } from 'react'
import { useForm } from '@tanstack/react-form'

import { presentError } from '@/shared/errors'
import { Alert } from '@/shared/ui/alert'
import { Button } from '@/shared/ui/button'
import { DatePickerField } from '@/shared/ui/date-picker-field'
import { Dialog } from '@/shared/ui/dialog'
import { DropdownSelect } from '@/shared/ui/dropdown-select'
import { FormControl, TextArea, TextInput } from '@/shared/ui/form-control'
import { FormSection } from '@/shared/ui/form-section'

import type {
  RevenueObjectiveDto,
  RevenueObjectiveInput,
  RevenueObjectiveStatus,
} from '../features/performance/performance.api'

type Values = {
  title: string
  description: string
  periodStart: string
  periodEnd: string
  status: RevenueObjectiveStatus
}

const statuses = [
  { value: 'draft', label: 'Draft' },
  { value: 'active', label: 'Active' },
  { value: 'completed', label: 'Completed' },
  { value: 'archived', label: 'Archived' },
] as const

function validDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const date = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
}

function valuesFor(objective: RevenueObjectiveDto | null): Values {
  return {
    title: objective?.title ?? '',
    description: objective?.description ?? '',
    periodStart: objective?.period_start ?? '',
    periodEnd: objective?.period_end ?? '',
    status: objective?.lifecycle_status ?? 'active',
  }
}

function validate(values: Values): Partial<Record<keyof Values, string>> {
  const errors: Partial<Record<keyof Values, string>> = {}
  const title = values.title.trim()
  if (title.length < 2) errors.title = 'Enter an objective title.'
  else if (title.length > 255) errors.title = 'Use 255 characters or fewer.'
  if (values.description.length > 5000) errors.description = 'Use 5,000 characters or fewer.'
  if (!validDate(values.periodStart)) errors.periodStart = 'Choose a valid start date.'
  if (!validDate(values.periodEnd)) errors.periodEnd = 'Choose a valid end date.'
  if (
    validDate(values.periodStart) &&
    validDate(values.periodEnd) &&
    values.periodEnd < values.periodStart
  ) {
    errors.periodEnd = 'The end date must be on or after the start date.'
  }
  return errors
}

export function ObjectiveFormDialog({
  open,
  objective,
  saving,
  onOpenChange,
  onSave,
}: {
  open: boolean
  objective: RevenueObjectiveDto | null
  saving: boolean
  onOpenChange: (open: boolean) => void
  onSave: (input: RevenueObjectiveInput) => Promise<unknown>
}) {
  const [errors, setErrors] = useState<Partial<Record<keyof Values, string>>>({})
  const [formError, setFormError] = useState('')
  const form = useForm({
    defaultValues: valuesFor(objective),
    onSubmit: async ({ value }) => {
      const nextErrors = validate(value)
      setErrors(nextErrors)
      setFormError('')
      if (Object.keys(nextErrors).length) {
        document.getElementById(`revenue-objective-${Object.keys(nextErrors)[0]}`)?.focus()
        return
      }
      try {
        await onSave({
          title: value.title.trim(),
          description: value.description.trim(),
          period_start: value.periodStart,
          period_end: value.periodEnd,
          status: value.status,
        })
      } catch (error) {
        setFormError(presentError(error, 'form-submit').message)
      }
    },
  })

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setFormError('')
    void form.handleSubmit()
  }

  function clearError(key: keyof Values) {
    setErrors((current) => ({ ...current, [key]: undefined }))
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!saving) onOpenChange(next)
      }}
      title={objective ? 'Edit revenue objective' : 'Create revenue objective'}
      description="Set a company revenue objective and the period it covers."
      size="lg"
      fitContent
      compactOnMobile
      dismissDisabled={saving}
      footer={
        <>
          <Button variant="outline" disabled={saving} onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="submit" form="revenue-objective-form" isLoading={saving}>
            {objective ? 'Save changes' : 'Create objective'}
          </Button>
        </>
      }
    >
      <form id="revenue-objective-form" noValidate onSubmit={submit} className="space-y-4">
        {formError ? (
          <Alert tone="danger" title="Objective not saved" role="alert">
            {formError} Your changes are still here.
          </Alert>
        ) : null}
        <FormSection className="tablet:grid-cols-2 grid gap-4">
          <form.Field name="title">
            {(field) => (
              <FormControl
                id="revenue-objective-title"
                label="Objective title"
                required
                error={errors.title}
                className="tablet:col-span-2"
              >
                <TextInput
                  maxLength={255}
                  autoComplete="off"
                  placeholder="e.g. Grow qualified property revenue"
                  value={field.state.value}
                  onChange={(event) => {
                    field.handleChange(event.currentTarget.value)
                    clearError('title')
                  }}
                />
              </FormControl>
            )}
          </form.Field>
          <form.Field name="description">
            {(field) => (
              <FormControl
                id="revenue-objective-description"
                label="Description"
                error={errors.description}
                className="tablet:col-span-2"
              >
                <TextArea
                  rows={3}
                  maxLength={5000}
                  placeholder="Add context for the objective and how success will be measured."
                  value={field.state.value}
                  onChange={(event) => {
                    field.handleChange(event.currentTarget.value)
                    clearError('description')
                  }}
                />
              </FormControl>
            )}
          </form.Field>
          <form.Field name="periodStart">
            {(field) => (
              <FormControl
                id="revenue-objective-periodStart"
                label="Period starts"
                required
                error={errors.periodStart}
              >
                <DatePickerField
                  max={form.state.values.periodEnd || undefined}
                  value={field.state.value}
                  required
                  onValueChange={(periodStart) => {
                    field.handleChange(periodStart)
                    clearError('periodStart')
                  }}
                />
              </FormControl>
            )}
          </form.Field>
          <form.Field name="periodEnd">
            {(field) => (
              <FormControl
                id="revenue-objective-periodEnd"
                label="Period ends"
                required
                error={errors.periodEnd}
              >
                <DatePickerField
                  min={form.state.values.periodStart || undefined}
                  value={field.state.value}
                  required
                  onValueChange={(periodEnd) => {
                    field.handleChange(periodEnd)
                    clearError('periodEnd')
                  }}
                />
              </FormControl>
            )}
          </form.Field>
          {objective ? (
            <form.Field name="status">
              {(field) => (
                <FormControl
                  id="revenue-objective-status"
                  label="Objective status"
                  className="tablet:col-span-2"
                >
                  <DropdownSelect
                    value={field.state.value}
                    options={[...statuses]}
                    onChange={(value) => field.handleChange(value as RevenueObjectiveStatus)}
                    aria-label="Objective status"
                  />
                </FormControl>
              )}
            </form.Field>
          ) : null}
        </FormSection>
      </form>
    </Dialog>
  )
}
