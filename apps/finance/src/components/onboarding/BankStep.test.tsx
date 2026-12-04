import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import BankStep from './BankStep'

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

beforeEach(() => {
  state.appUser = { uid: 'u1', bankName: '', bankAccount: '' }
  state.updateAppUser = vi.fn().mockResolvedValue(undefined)
  state.toast = vi.fn()
})

const accountInput = () => screen.getByLabelText(/field.bankAccount/) as HTMLInputElement
const next = () => screen.getByRole('button', { name: 'common.next' })

describe('BankStep', () => {
  it('prefills the stored account and says why it is asked', () => {
    state.appUser = { ...state.appUser, bankName: '신한은행', bankAccount: '110-123-456789' }
    render(<BankStep onNext={vi.fn()} onSkip={vi.fn()} />)
    expect(accountInput().value).toBe('110-123-456789')
    expect(screen.getByText('onboarding.bank.why')).toBeInTheDocument()
  })

  it('saves the formatted account on 다음, then advances', async () => {
    state.appUser = { ...state.appUser, bankName: '신한은행' }
    const onNext = vi.fn()
    render(<BankStep onNext={onNext} onSkip={vi.fn()} />)
    fireEvent.change(accountInput(), { target: { value: '110123456789' } })
    fireEvent.click(next())
    await waitFor(() => expect(onNext).toHaveBeenCalledTimes(1))
    expect(state.updateAppUser).toHaveBeenCalledWith({
      bankName: '신한은행',
      bankAccount: '110-123-456789'
    })
  })

  it('advances on 나중에 하기 without saving', () => {
    const onSkip = vi.fn()
    render(<BankStep onNext={vi.fn()} onSkip={onSkip} />)
    fireEvent.change(accountInput(), { target: { value: '123' } })
    fireEvent.click(screen.getByRole('button', { name: 'onboarding.later' }))
    expect(onSkip).toHaveBeenCalledTimes(1)
    expect(state.updateAppUser).not.toHaveBeenCalled()
  })

  it('treats 다음 with empty fields like a skip instead of blanking stored values', async () => {
    const onNext = vi.fn()
    render(<BankStep onNext={onNext} onSkip={vi.fn()} />)
    fireEvent.click(next())
    await waitFor(() => expect(onNext).toHaveBeenCalledTimes(1))
    expect(state.updateAppUser).not.toHaveBeenCalled()
  })

  it('stays on the step when only one of bank and account is filled', () => {
    state.appUser = { ...state.appUser, bankName: '신한은행', bankAccount: '110-123-456789' }
    const onNext = vi.fn()
    render(<BankStep onNext={onNext} onSkip={vi.fn()} />)
    fireEvent.change(accountInput(), { target: { value: '' } })
    fireEvent.click(next())
    expect(screen.getByText('onboarding.bank.incomplete')).toBeInTheDocument()
    expect(onNext).not.toHaveBeenCalled()
    expect(state.updateAppUser).not.toHaveBeenCalled()
  })

  it('stays on the step and reports a failed save', async () => {
    state.appUser = { ...state.appUser, bankName: '신한은행' }
    state.updateAppUser = vi.fn().mockRejectedValue(new Error('denied'))
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const onNext = vi.fn()
    render(<BankStep onNext={onNext} onSkip={vi.fn()} />)
    fireEvent.change(accountInput(), { target: { value: '110123456789' } })
    fireEvent.click(next())
    await waitFor(() =>
      expect(state.toast).toHaveBeenCalledWith({
        variant: 'danger',
        message: 'settings.saveFailed'
      })
    )
    expect(onNext).not.toHaveBeenCalled()
  })

  it('shows 이전 only when there is a previous step', () => {
    const onBack = vi.fn()
    const { rerender } = render(<BankStep onNext={vi.fn()} onSkip={vi.fn()} />)
    expect(screen.queryByRole('button', { name: 'onboarding.previous' })).not.toBeInTheDocument()
    rerender(<BankStep onNext={vi.fn()} onSkip={vi.fn()} onBack={onBack} />)
    fireEvent.click(screen.getByRole('button', { name: 'onboarding.previous' }))
    expect(onBack).toHaveBeenCalledTimes(1)
  })
})
