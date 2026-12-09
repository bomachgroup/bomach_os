import { useState } from 'react'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { MarketingFilePicker, MarketingImagePicker } from './marketing-image-picker'

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('marketing file pickers', () => {
  it('previews and releases a selected image', async () => {
    const user = userEvent.setup()
    const createObjectURL = vi.fn(() => 'blob:marketing-preview')
    const revokeObjectURL = vi.fn()
    vi.stubGlobal('URL', { createObjectURL, revokeObjectURL })
    const onClear = vi.fn()

    function ImagePickerHarness() {
      const [file, setFile] = useState<File | null>(null)
      return (
        <MarketingImagePicker
          id="campaign-hero"
          label="Choose hero image"
          currentUrl=""
          file={file}
          onChange={setFile}
          onClear={onClear}
        />
      )
    }

    render(<ImagePickerHarness />)
    const image = new File(['synthetic image'], 'campaign-hero.png', { type: 'image/png' })
    await user.upload(screen.getByLabelText('Choose hero image'), image)

    expect(createObjectURL).toHaveBeenCalledWith(image)
    expect(screen.getByAltText('')).toHaveAttribute('src', 'blob:marketing-preview')
    await user.click(screen.getByRole('button', { name: 'Remove image' }))
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:marketing-preview')
    expect(onClear).toHaveBeenCalledOnce()
    expect(screen.queryByAltText('')).not.toBeInTheDocument()
  })

  it('does not treat a document as an image preview', async () => {
    const user = userEvent.setup()
    const createObjectURL = vi.fn(() => 'blob:unused-preview')
    const revokeObjectURL = vi.fn()
    vi.stubGlobal('URL', { createObjectURL, revokeObjectURL })
    const onClear = vi.fn()

    function FilePickerHarness() {
      const [file, setFile] = useState<File | null>(null)
      return (
        <MarketingFilePicker
          id="campaign-document"
          label="Choose campaign file"
          accept=".pdf"
          currentUrl=""
          currentLabel=""
          file={file}
          onChange={setFile}
          onClear={onClear}
        />
      )
    }

    render(<FilePickerHarness />)
    const document = new File(['synthetic document'], 'campaign-brief.pdf', {
      type: 'application/pdf',
    })
    await user.upload(screen.getByLabelText('Choose campaign file'), document)

    expect(createObjectURL).not.toHaveBeenCalled()
    expect(screen.getByText('campaign-brief.pdf')).toBeVisible()
    expect(screen.queryByAltText('')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Remove file' }))
    expect(onClear).toHaveBeenCalledOnce()
    expect(revokeObjectURL).not.toHaveBeenCalled()
  })
})
