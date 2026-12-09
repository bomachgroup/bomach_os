function pad(value: number) {
  return String(value).padStart(2, '0')
}

export function localDateFromIso(value: string | null): string {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

export function localTimeFromIso(value: string | null, fallback = '09:00'): string {
  if (!value) return fallback
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return fallback
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`
}

export function localDateTimeToIso(date: string, time: string, fallback = '09:00'): string | null {
  if (!date) return null
  const value = new Date(`${date}T${time || fallback}:00`)
  return Number.isNaN(value.getTime()) ? null : value.toISOString()
}
