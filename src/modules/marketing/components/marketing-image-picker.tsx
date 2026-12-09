import { useEffect, useRef, useState } from 'react'
import { FileUp, ImagePlus, X } from 'lucide-react'

import { Button } from '@/shared/ui/button'

const MAX_IMAGE_BYTES = 15 * 1024 * 1024

function isImageFile(file: File) {
  return (
    ['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(file.type) ||
    /\.(gif|jpe?g|png|webp)$/i.test(file.name)
  )
}

function useFilePreview(file: File | null) {
  const [preview, setPreview] = useState<{ file: File; url: string } | null>(null)
  const previewRef = useRef<string | null>(null)

  function updatePreview(nextFile: File | null) {
    if (previewRef.current) URL.revokeObjectURL(previewRef.current)
    previewRef.current = nextFile ? URL.createObjectURL(nextFile) : null
    setPreview(nextFile && previewRef.current ? { file: nextFile, url: previewRef.current } : null)
  }

  useEffect(() => {
    if (!file && previewRef.current) {
      URL.revokeObjectURL(previewRef.current)
      previewRef.current = null
    }
  }, [file])

  useEffect(
    () => () => {
      if (previewRef.current) URL.revokeObjectURL(previewRef.current)
    },
    [],
  )

  return [file && preview?.file === file ? preview.url : '', updatePreview] as const
}

export function MarketingImagePicker({
  id,
  label,
  currentUrl,
  file,
  onChange,
  onClear,
  disabled = false,
}: {
  id: string
  label: string
  currentUrl: string
  file: File | null
  onChange: (file: File | null) => void
  onClear: () => void
  disabled?: boolean
}) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [previewUrl, updatePreview] = useFilePreview(file)
  const [error, setError] = useState('')

  function selectImage(list: FileList | null) {
    const selected = list?.item(0)
    if (!selected) return
    if (!isImageFile(selected)) {
      setError('Choose an image file.')
    } else if (selected.size > MAX_IMAGE_BYTES) {
      setError('The image must be 15 MB or smaller.')
    } else {
      setError('')
      updatePreview(selected)
      onChange(selected)
    }
    if (inputRef.current) inputRef.current.value = ''
  }

  const imageUrl = previewUrl || (!file ? currentUrl : '')

  return (
    <div className="space-y-2">
      <input
        ref={inputRef}
        id={id}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif,.jpg,.jpeg,.png,.webp,.gif"
        disabled={disabled}
        className="sr-only"
        aria-label={label}
        onChange={(event) => selectImage(event.currentTarget.files)}
      />
      <div className="border-border-subtle bg-surface rounded-control flex min-w-0 items-center gap-3 border p-3">
        <div className="bg-surface-muted border-border-subtle rounded-control flex size-16 shrink-0 items-center justify-center overflow-hidden border">
          {imageUrl ? (
            <img src={imageUrl} alt="" className="size-full object-cover" />
          ) : (
            <ImagePlus className="text-text-muted size-6" aria-hidden="true" />
          )}
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-body-sm text-text-primary truncate font-medium">
            {file?.name ?? (currentUrl ? 'Current image' : 'No image selected')}
          </p>
          <p className="text-caption text-text-secondary mt-0.5">
            {file
              ? 'JPG, PNG, WEBP, or GIF · ready to upload · maximum 15 MB'
              : 'Choose a JPG, PNG, WEBP, or GIF image · maximum 15 MB'}
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={disabled}
              leadingIcon={<ImagePlus className="size-3.5" aria-hidden="true" />}
              onClick={() => inputRef.current?.click()}
            >
              {file || currentUrl ? 'Replace image' : 'Choose image'}
            </Button>
            {file || currentUrl ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={disabled}
                leadingIcon={<X className="size-3.5" aria-hidden="true" />}
                onClick={() => {
                  setError('')
                  updatePreview(null)
                  onChange(null)
                  onClear()
                }}
              >
                Remove image
              </Button>
            ) : null}
          </div>
        </div>
      </div>
      {error ? (
        <p className="text-caption text-danger-foreground" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  )
}

export function MarketingFilePicker({
  id,
  label,
  accept,
  currentUrl,
  currentLabel,
  file,
  onChange,
  onClear,
  disabled = false,
}: {
  id: string
  label: string
  accept: string
  currentUrl: string
  currentLabel: string
  file: File | null
  onChange: (file: File | null) => void
  onClear: () => void
  disabled?: boolean
}) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [error, setError] = useState('')
  const [previewUrl, updatePreview] = useFilePreview(file)

  function selectFile(list: FileList | null) {
    const selected = list?.item(0)
    if (!selected) return
    if (selected.size > MAX_IMAGE_BYTES) {
      setError('The file must be 15 MB or smaller.')
    } else {
      setError('')
      updatePreview(isImageFile(selected) ? selected : null)
      onChange(selected)
    }
    if (inputRef.current) inputRef.current.value = ''
  }

  return (
    <div className="space-y-2">
      <input
        ref={inputRef}
        id={id}
        type="file"
        accept={accept}
        disabled={disabled}
        className="sr-only"
        aria-label={label}
        onChange={(event) => selectFile(event.currentTarget.files)}
      />
      <div className="border-border-subtle bg-surface rounded-control flex min-w-0 items-center gap-3 border p-3">
        <div className="bg-surface-muted border-border-subtle rounded-control flex size-16 shrink-0 items-center justify-center overflow-hidden border">
          {previewUrl ? (
            <img src={previewUrl} alt="" className="size-full object-cover" />
          ) : (
            <FileUp className="text-nav-area-marketing size-6" aria-hidden="true" />
          )}
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-body-sm text-text-primary truncate font-medium">
            {file?.name ?? (currentUrl ? currentLabel : 'No file selected')}
          </p>
          <p className="text-caption text-text-secondary mt-0.5">
            {file
              ? (file.size / (1024 * 1024)).toFixed(1) + ' MB · ready to upload'
              : 'Choose a file from this device · maximum 15 MB'}
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={disabled}
              leadingIcon={<FileUp className="size-3.5" aria-hidden="true" />}
              onClick={() => inputRef.current?.click()}
            >
              {file || currentUrl ? 'Replace file' : 'Choose file'}
            </Button>
            {currentUrl && !file ? (
              <a
                className="text-caption text-nav-area-marketing inline-flex min-h-9 items-center font-semibold"
                href={currentUrl}
                target="_blank"
                rel="noreferrer"
              >
                View current file
              </a>
            ) : null}
            {file ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={disabled}
                leadingIcon={<X className="size-3.5" aria-hidden="true" />}
                onClick={() => {
                  setError('')
                  updatePreview(null)
                  onChange(null)
                  onClear()
                }}
              >
                Remove file
              </Button>
            ) : null}
          </div>
        </div>
      </div>
      {error ? (
        <p className="text-caption text-danger-foreground" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  )
}
