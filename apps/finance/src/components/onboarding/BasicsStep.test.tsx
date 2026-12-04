import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import BasicsStep from './BasicsStep'

const state = vi.hoisted(() => ({
  appUser: {} as Record<string, unknown>,
  updateAppUser: vi.fn(),
  logout: vi.fn(),
  toast: vi.fn()
}))

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'ko' } })
}))
vi.mock('../../contexts/AuthContext', () => ({
  useAuth: () => ({
    appUser: state.appUser,
    updateAppUser: state.updateAppUser,
    logout: state.logout
  })
}))
vi.mock('trust-ui-react', async (importOriginal) => ({
  ...(await importOriginal<typeof import('trust-ui-react')>()),
  useToast: () => ({ toast: state.toast })
}))

beforeEach(() => {
  state.appUser = {
    uid: 'u1',
    name: 'Google Name',
    displayName: '',
    phone: '',
    defaultCommittee: 'operations'
  }
  state.updateAppUser = vi.fn().mockResolvedValue(undefined)
  state.logout = vi.fn()
  state.toast = vi.fn()
})

const nameInput = () => screen.getByLabelText(/field.displayName/) as HTMLInputElement
const phoneInput = () => screen.getByLabelText(/field.phone/) as HTMLInputElement

function fillRequired() {
  fireEvent.change(phoneInput(), { target: { value: '01012345678' } })
  fireEvent.click(screen.getByLabelText('committee.preparation'))
}

describe('BasicsStep', () => {
  it('prefills the name from the Google account', () => {
    render(<BasicsStep onNext={vi.fn()} />)
    expect(nameInput().value).toBe('Google Name')
  })

  it('prefills a stored display name, phone and committee for a consent-only user', () => {
    state.appUser = {
      ...state.appUser,
      displayName: 'Stored',
      phone: '010-1111-2222',
      defaultCommittee: 'preparation'
    }
    render(<BasicsStep onNext={vi.fn()} />)
    expect(nameInput().value).toBe('Stored')
    expect(phoneInput().value).toBe('010-1111-2222')
    expect((screen.getByLabelText('committee.preparation') as HTMLInputElement).checked).toBe(true)
  })

  it('does not preselect the committee for a brand-new account', () => {
    render(<BasicsStep onNext={vi.fn()} />)
    expect((screen.getByLabelText('committee.operations') as HTMLInputElement).checked).toBe(false)
  })

  it('requires consent before saving', async () => {
    const onNext = vi.fn()
    render(<BasicsStep onNext={onNext} />)
    fillRequired()
    fireEvent.click(screen.getByRole('button', { name: 'common.next' }))
    expect(await screen.findByText('validation.consentRequired')).toBeInTheDocument()
    expect(state.updateAppUser).not.toHaveBeenCalled()
    expect(onNext).not.toHaveBeenCalled()
  })

  it('saves the basics with consent, then moves on', async () => {
    const onNext = vi.fn()
    render(<BasicsStep onNext={onNext} />)
    fillRequired()
    fireEvent.click(screen.getByLabelText('consent.checkboxLabel'))
    fireEvent.click(screen.getByRole('button', { name: 'common.next' }))
    await waitFor(() => expect(onNext).toHaveBeenCalledTimes(1))
    expect(state.updateAppUser).toHaveBeenCalledWith({
      displayName: 'Google Name',
      phone: '010-1234-5678',
      defaultCommittee: 'preparation',
      consentAgreedAt: expect.any(String)
    })
  })

  it('stays on the step and reports a failed save', async () => {
    state.updateAppUser = vi.fn().mockRejectedValue(new Error('boom'))
    const onNext = vi.fn()
    vi.spyOn(console, 'error').mockImplementation(() => {})
    render(<BasicsStep onNext={onNext} />)
    fillRequired()
    fireEvent.click(screen.getByLabelText('consent.checkboxLabel'))
    fireEvent.click(screen.getByRole('button', { name: 'common.next' }))
    await waitFor(() => expect(state.toast).toHaveBeenCalled())
    expect(onNext).not.toHaveBeenCalled()
  })

  it('signs out when the user declines consent', () => {
    render(<BasicsStep onNext={vi.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: 'onboarding.basics.decline' }))
    expect(state.logout).toHaveBeenCalledTimes(1)
  })
})
