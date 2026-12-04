import { createRef } from 'react'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import SignaturePad, { type SignaturePadRef } from './SignaturePad'

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'ko' } })
}))

const STORED = 'data:image/png;base64,AAAA'

function mockPointer(coarse: boolean) {
  vi.stubGlobal(
    'matchMedia',
    vi.fn().mockImplementation((q: string) => ({ matches: coarse && q.includes('coarse') }))
  )
}

afterEach(() => vi.unstubAllGlobals())

describe('SignaturePad', () => {
  it('shows a stored signature read-only until "다시 서명"', () => {
    mockPointer(false)
    const onChange = vi.fn()
    render(<SignaturePad initialData={STORED} onChange={onChange} />)
    const canvas = screen.getByLabelText('field.signature')
    expect(canvas).toHaveStyle({ touchAction: 'auto' })

    fireEvent.click(screen.getByRole('button', { name: 'signature.signAgain' }))
    expect(onChange).toHaveBeenCalledWith('')
    expect(canvas).toHaveStyle({ touchAction: 'none' })
    expect(screen.queryByRole('button', { name: 'signature.signAgain' })).not.toBeInTheDocument()
  })

  it('lock() stops accepting strokes after a save', () => {
    mockPointer(false)
    const ref = createRef<SignaturePadRef>()
    render(<SignaturePad ref={ref} />)
    const canvas = screen.getByLabelText('field.signature')
    expect(canvas).toHaveStyle({ touchAction: 'none' })
    act(() => ref.current?.lock())
    expect(canvas).toHaveStyle({ touchAction: 'auto' })
  })

  it('on touch screens an empty pad waits for a tap so swipes scroll the page', () => {
    mockPointer(true)
    render(<SignaturePad />)
    const canvas = screen.getByLabelText('field.signature')
    expect(canvas).toHaveStyle({ touchAction: 'auto' })
    fireEvent.click(screen.getByRole('button', { name: 'signature.tapToSign' }))
    expect(canvas).toHaveStyle({ touchAction: 'none' })
  })
})
