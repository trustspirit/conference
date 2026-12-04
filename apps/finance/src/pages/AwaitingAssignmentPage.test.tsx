import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import ko from '../locales/ko.json'
import en from '../locales/en.json'
import AwaitingAssignmentPage from './AwaitingAssignmentPage'

const state = vi.hoisted(() => ({
  appUser: null as Record<string, unknown> | null,
  dict: {} as unknown
}))

function text(key: string, opts?: Record<string, unknown>): string {
  const v = key
    .split('.')
    .reduce<unknown>((node, k) => (node as Record<string, unknown> | undefined)?.[k], state.dict)
  if (typeof v !== 'string') return key
  return v.replace(/\{\{(\w+)\}\}/g, (_, name: string) => String(opts?.[name] ?? ''))
}

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: text, i18n: { language: 'ko' } })
}))
vi.mock('../contexts/AuthContext', () => ({
  useAuth: () => ({ appUser: state.appUser })
}))
vi.mock('../components/ProjectEntryShell', () => ({
  default: ({ children }: { children: React.ReactNode }) => <div>{children}</div>
}))
vi.mock('../components/signup/ProjectRequestPicker', () => ({ default: () => null }))

const complete = {
  uid: 'u1',
  bankName: 'B',
  bankAccount: '1',
  bankBookPath: 'p',
  signature: 's'
}

function renderPage() {
  return render(
    <MemoryRouter>
      <AwaitingAssignmentPage />
    </MemoryRouter>
  )
}

beforeEach(() => {
  state.dict = ko
  state.appUser = complete
})

describe('AwaitingAssignmentPage', () => {
  it('lists every missing item with a link to settings', () => {
    state.appUser = { uid: 'u1' }
    renderPage()
    expect(
      screen.getByText('아직 등록하지 않은 정보: 은행 정보 · 통장 사본 · 서명')
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '내 설정에서 등록하기' })).toHaveAttribute(
      'href',
      '/profile'
    )
  })

  it('lists only what is missing', () => {
    state.appUser = { ...complete, bankBookPath: '', signature: '' }
    renderPage()
    expect(screen.getByText('아직 등록하지 않은 정보: 통장 사본 · 서명')).toBeInTheDocument()
  })

  it('shows nothing when everything is registered', () => {
    renderPage()
    expect(screen.queryByText(/아직 등록하지 않은 정보/)).not.toBeInTheDocument()
    expect(screen.queryByRole('link')).not.toBeInTheDocument()
  })

  it('has English copy', () => {
    state.dict = en
    state.appUser = { ...complete, bankName: '' }
    renderPage()
    expect(screen.getByText('Not added yet: Bank details')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Add in Personal Settings' })).toBeInTheDocument()
  })
})
