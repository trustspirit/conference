import { describe, it, expect, vi, beforeEach } from 'vitest'
import { act, render, screen, fireEvent, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import BankBookStep from './BankBookStep'

const state = vi.hoisted(() => ({
  appUser: {} as Record<string, unknown>,
  updateAppUser: vi.fn(),
  upload: vi.fn()
}))

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'ko' } })
}))
vi.mock('../../contexts/AuthContext', () => ({
  useAuth: () => ({ appUser: state.appUser, updateAppUser: state.updateAppUser })
}))
vi.mock('trust-ui-react', async (importOriginal) => ({
  ...(await importOriginal<typeof import('trust-ui-react')>()),
  useToast: () => ({ toast: vi.fn() })
}))
vi.mock('../../hooks/queries/useCloudFunctions', () => ({
  useUploadBankBook: () => ({ mutateAsync: state.upload })
}))

beforeEach(() => {
  state.appUser = { uid: 'u1', bankBookPath: '', bankBookUrl: '' }
  state.updateAppUser = vi.fn().mockResolvedValue(undefined)
  state.upload = vi.fn()
})

function renderStep(props: Partial<React.ComponentProps<typeof BankBookStep>> = {}) {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <BankBookStep onNext={vi.fn()} onSkip={vi.fn()} {...props} />
    </QueryClientProvider>
  )
}

const next = () => screen.getByRole('button', { name: 'common.next' })

function pickFile() {
  const input = document.querySelector('input[type="file"]') as HTMLInputElement
  const file = new File(['x'], 'book.png', { type: 'image/png' })
  fireEvent.change(input, { target: { files: [file] } })
}

describe('BankBookStep', () => {
  it('says why the copy is asked for', () => {
    renderStep()
    expect(screen.getByText('onboarding.bankbook.why')).toBeInTheDocument()
  })

  it('shows the bankbook already on file', () => {
    state.appUser = { ...state.appUser, bankBookPath: 'p', bankBookUrl: 'https://x/book.png' }
    renderStep()
    expect(screen.getByText('settings.bankBookUploaded')).toBeInTheDocument()
  })

  it('uploads as soon as a file is picked and blocks 다음 until it finishes', async () => {
    let finish!: (v: { storagePath: string; url: string }) => void
    state.upload = vi.fn(() => new Promise((r) => (finish = r)))
    renderStep()
    expect(next()).not.toBeDisabled()
    pickFile()
    await waitFor(() => expect(state.upload).toHaveBeenCalledTimes(1))
    expect(next()).toBeDisabled()
    expect(screen.getByText('onboarding.bankbook.uploadFirst')).toBeInTheDocument()
    await act(async () => finish({ storagePath: 'bankbook/u1/x.png', url: 'https://x' }))
    expect(state.updateAppUser).toHaveBeenCalledWith({
      bankBookImage: '',
      bankBookPath: 'bankbook/u1/x.png',
      bankBookUrl: 'https://x'
    })
    expect(next()).not.toBeDisabled()
  })

  it('blocks 이전 and 나중에 하기 while the upload is in flight', async () => {
    let finish!: (v: { storagePath: string; url: string }) => void
    state.upload = vi.fn(() => new Promise((r) => (finish = r)))
    renderStep({ onBack: vi.fn() })
    const back = () => screen.getByRole('button', { name: 'onboarding.previous' })
    const later = () => screen.getByRole('button', { name: 'onboarding.later' })
    expect(back()).not.toBeDisabled()
    expect(later()).not.toBeDisabled()
    pickFile()
    await waitFor(() => expect(state.upload).toHaveBeenCalledTimes(1))
    expect(back()).toBeDisabled()
    expect(later()).toBeDisabled()
    await act(async () => finish({ storagePath: 'bankbook/u1/x.png', url: 'https://x' }))
    expect(back()).not.toBeDisabled()
    expect(later()).not.toBeDisabled()
  })

  it('advances on 다음 without writing anything itself', () => {
    const onNext = vi.fn()
    renderStep({ onNext })
    fireEvent.click(next())
    expect(onNext).toHaveBeenCalledTimes(1)
    expect(state.updateAppUser).not.toHaveBeenCalled()
  })

  it('advances on 나중에 하기', () => {
    const onSkip = vi.fn()
    renderStep({ onSkip })
    fireEvent.click(screen.getByRole('button', { name: 'onboarding.later' }))
    expect(onSkip).toHaveBeenCalledTimes(1)
  })
})
