import { useState, type FormEvent } from 'react'
import { useForm } from '@tanstack/react-form'

import { presentError } from '@/shared/errors'
import { Alert } from '@/shared/ui/alert'
import { Button } from '@/shared/ui/button'
import { Dialog } from '@/shared/ui/dialog'
import { FormControl, TextInput } from '@/shared/ui/form-control'
import { FormSection } from '@/shared/ui/form-section'

import type {
  RevenueKeyResultDto,
  RevenueKeyResultInput,
} from '../features/performance/performance.api'

type Values = {
  title: string
  targetValue: string
  actualValue: string
  unit: string
  weight: string
}

function valuesFor(item: RevenueKeyResultDto | null): Values {
  return {
    title: item?.title ?? '',
    targetValue: String(item?.target_value ?? ''),
    actualValue: String(item?.actual_value ?? ''),
    unit: item?.unit ?? '',
    weight: String(item?.weight ?? 1),
  }
}

function decimal(value: string, maxWholeDigits: number): boolean {
  return new RegExp(`^\\d{1,${maxWholeDigits}}(?:\\.\\d{1,2})?$`).test(value.trim())
}

function validate(values: Values, linkedProgress: boolean): Partial<Record<keyof Values, string>> {
  const errors: Partial<Record<keyof Values, string>> = {}
  const title = values.title.trim()
  if (title.length < 2) errors.title = 'Enter a key result title.'
  else if (title.length > 255) errors.title = 'Use 255 characters or fewer.'
  if (values.unit.length > 100) errors.unit = 'Use 100 characters or fewer.'
  if (!decimal(values.weight, 3) || Number(values.weight) <= 0 || Number(values.weight) > 100) {
    errors.weight = 'Enter a weight greater than 0 and no more than 100.'
  }
  if (!linkedProgress) {
    if (!decimal(values.targetValue, 13))
      errors.targetValue = 'Enter a non-negative amount with up to 2 decimal places.'
    if (!decimal(values.actualValue, 13))
      errors.actualValue = 'Enter a non-negative amount with up to 2 decimal places.'
  }
  return errors
}

export function KeyResultFormDialog({
  open,
  objectiveTitle,
  item,
  saving,
  onOpenChange,
  onSave,
}: {
  open: boolean
  objectiveTitle: string
  item: RevenueKeyResultDto | null
  saving: boolean
  onOpenChange: (open: boolean) => void
  onSave: (input: RevenueKeyResultInput) => Promise<unknown>
}) {
  const linkedProgress = Boolean(item && item.progress_mode && item.progress_mode !== 'manual')
  const [errors, setErrors] = useState<Partial<Record<keyof Values, string>>>({})
  const [formError, setFormError] = useState('')
  const form = useForm({
    defaultValues: valuesFor(item),
    onSubmit: async ({ value }) => {
      const nextErrors = validate(value, linkedProgress)
      setErrors(nextErrors)
      setFormError('')
      if (Object.keys(nextErrors).length) {
        document.getElementById(`revenue-key-result-${Object.keys(nextErrors)[0]}`)?.focus()
        return
      }
      const payload: RevenueKeyResultInput = {
        title: value.title.trim(),
        weight: Number(value.weight),
      }
      if (!linkedProgress) {
        payload.target_value = Number(value.targetValue)
        payload.actual_value = Number(value.actualValue)
        payload.unit = value.unit.trim()
        payload.progress_mode = 'manual'
      }
      await onSave(payload).catch((error: unknown) => {
        setFormError(presentError(error, 'form-submit').message)
      })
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
      title={item ? 'Edit key result' : 'Add key result'}
      description={`Measure progress for ${objectiveTitle}.`}
      size="md"
      fitContent
      compactOnMobile
      dismissDisabled={saving}
      footer={
        <>
          <Button variant="outline" disabled={saving} onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="submit" form="revenue-key-result-form" isLoading={saving}>
            {item ? 'Save changes' : 'Add key result'}
          </Button>
        </>
      }
    >
      <form id="revenue-key-result-form" noValidate onSubmit={submit} className="space-y-4">
        {formError ? (
          <Alert tone="danger" title="Key result not saved" role="alert">
            {formError} Your changes are still here.
          </Alert>
        ) : null}
        <FormSection className="space-y-4">
          {linkedProgress ? (
            <Alert tone="info" title="Progress is linked to an employee measure">
              This key result is connected to an HR target or KPI. You can change its title and
              weight here; its progress values remain managed by that source.
            </Alert>
          ) : (
            <p className="text-body-sm text-text-secondary">
              Manual progress uses the actual value you enter. Linked HR target and KPI workflows
              stay in their existing modules.
            </p>
          )}
          <form.Field name="title">
            {(field) => (
              <FormControl
                id="revenue-key-result-title"
                label="Key result"
                required
                error={errors.title}
              >
                <TextInput
                  maxLength={255}
                  placeholder="e.g. Close qualified opportunities"
                  value={field.state.value}
                  onChange={(event) => {
                    field.handleChange(event.currentTarget.value)
                    clearError('title')
                  }}
                />
              </FormControl>
            )}
          </form.Field>
          <div className="tablet:grid-cols-2 grid gap-4">
            <form.Field name="targetValue">
              {(field) => (
                <FormControl
                  id="revenue-key-result-targetValue"
                  label="Target value"
                  required={!linkedProgress}
                  error={errors.targetValue}
                >
                  <TextInput
                    type="number"
                    min="0"
                    step="0.01"
                    inputMode="decimal"
                    disabled={linkedProgress}
                    value={field.state.value}
                    onChange={(event) => {
                      field.handleChange(event.currentTarget.value)
                      clearError('targetValue')
                    }}
                  />
                </FormControl>
              )}
            </form.Field>
            <form.Field name="actualValue">
              {(field) => (
                <FormControl
                  id="revenue-key-result-actualValue"
                  label="Current actual"
                  required={!linkedProgress}
                  error={errors.actualValue}
                >
                  <TextInput
                    type="number"
                    min="0"
                    step="0.01"
                    inputMode="decimal"
                    disabled={linkedProgress}
                    value={field.state.value}
                    onChange={(event) => {
                      field.handleChange(event.currentTarget.value)
                      clearError('actualValue')
                    }}
                  />
                </FormControl>
              )}
            </form.Field>
            <form.Field name="unit">
              {(field) => (
                <FormControl id="revenue-key-result-unit" label="Unit" error={errors.unit}>
                  <TextInput
                    maxLength={100}
                    placeholder="e.g. NGN or deals"
                    disabled={linkedProgress}
                    value={field.state.value}
                    onChange={(event) => {
                      field.handleChange(event.currentTarget.value)
                      clearError('unit')
                    }}
                  />
                </FormControl>
              )}
            </form.Field>
            <form.Field name="weight">
              {(field) => (
                <FormControl
                  id="revenue-key-result-weight"
                  label="Objective weight"
                  required
                  error={errors.weight}
                  description="Use a value from 0.01 to 100; larger values contribute more to objective progress."
                >
                  <TextInput
                    type="number"
                    min="0.01"
                    max="100"
                    step="0.01"
                    inputMode="decimal"
                    value={field.state.value}
                    onChange={(event) => {
                      field.handleChange(event.currentTarget.value)
                      clearError('weight')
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
