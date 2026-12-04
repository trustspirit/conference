import { describe, it, expect, vi, beforeEach } from 'vitest'
import { forwardRef, useImperativeHandle, useRef } from 'react'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import SignatureStep from './SignatureStep'

const state = vi.hoisted(() => ({
  appUser: {} as Record<string, unknown>,
  updateAppUser: vi.fn(),
  toast: vi.fn()
}))

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'ko' } })
}))
vi.mock('../../contexts/AuthContext', () => ({
  useAuth: () => ({ appUser: state.appUser, updateAppUser: state.updateAppUser })
}))
vi.mock('trust-ui-react', async (importOriginal) => ({
  ...(await importOriginal<typeof import('trust-ui-react')>()),
  useToast: () => ({ toast: state.toast })
}))
// jsdom has no canvas: stand in for the pad with its ref API and a "draw" button.
vi.mock('../SignaturePad', () => ({
  default: forwardRef<
    { clear(): void; hasDrawn(): boolean },
    { initialData?: string; onChange?: (d: string) => void }
  >(function FakePad({ initialData, onChange }, ref) {
    const drawn = useRef(!!initialData)
    useImperativeHandle(ref, () => ({
      clear: () => {
        drawn.current = false
        onChange?.('')
      },
      hasDrawn: () => drawn.current
    }))
    return (
      <>
        <button
          type="button"
          onClick={() => {
            drawn.current = true
            onChange?.('data:image/png;base64,new')
          }}
        >
          draw
        </button>
        <button
          type="button"
          onClick={() => {
            drawn.current = true
            onChange?.('')
          }}
        >
          wipe
        </button>
      </>
    )
  })
}))

beforeEach(() => {
  state.appUser = { uid: 'u1', signature: '' }
  state.updateAppUser = vi.fn().mockResolvedValue(undefined)
  state.toast = vi.fn()
})

const next = () => screen.getByRole('button', { name: 'common.next' })

describe('SignatureStep', () => {
  it('says why the signature is asked for', () => {
    render(<SignatureStep onNext={vi.fn()} onSkip={vi.fn()} />)
    expect(screen.getByText('onboarding.signature.why')).toBeInTheDocument()
  })

  it('keeps the stored signature when 다음 is pressed without drawing', async () => {
    state.appUser = { ...state.appUser, signature: 'data:image/png;base64,old' }
    const onNext = vi.fn()
    render(<SignatureStep onNext={onNext} onSkip={vi.fn()} />)
    fireEvent.click(next())
    await waitFor(() => expect(onNext).toHaveBeenCalledTimes(1))
    expect(state.updateAppUser).not.toHaveBeenCalled()
  })

  it('saves a new drawing on 다음', async () => {
    const onNext = vi.fn()
    render(<SignatureStep onNext={onNext} onSkip={vi.fn()} />)
    fireEvent.click(screen.getByText('draw'))
    fireEvent.click(next())
    await waitFor(() => expect(onNext).toHaveBeenCalledTimes(1))
    expect(state.updateAppUser).toHaveBeenCalledWith({ signature: 'data:image/png;base64,new' })
  })

  it('does not blank the stored signature when the pad is cleared', async () => {
    state.appUser = { ...state.appUser, signature: 'data:image/png;base64,old' }
    const onNext = vi.fn()
    render(<SignatureStep onNext={onNext} onSkip={vi.fn()} />)
    fireEvent.click(screen.getByText('wipe'))
    fireEvent.click(next())
    await waitFor(() => expect(onNext).toHaveBeenCalledTimes(1))
    expect(state.updateAppUser).not.toHaveBeenCalled()
  })

  it('advances on 나중에 하기 without saving a drawing', () => {
    const onSkip = vi.fn()
    render(<SignatureStep onNext={vi.fn()} onSkip={onSkip} />)
    fireEvent.click(screen.getByText('draw'))
    fireEvent.click(screen.getByRole('button', { name: 'onboarding.later' }))
    expect(onSkip).toHaveBeenCalledTimes(1)
    expect(state.updateAppUser).not.toHaveBeenCalled()
  })
})
