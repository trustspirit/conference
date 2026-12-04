import { describe, it, expect, vi, beforeEach } from 'vitest'
import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import PersonalSettings from './PersonalSettings'
import type { AppUser } from '../../types'

const state = vi.hoisted(() => ({
  updateAppUser: vi.fn(),
  toast: vi.fn(),
  padMounts: 0
}))

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (k: string) => k,
    i18n: { language: 'ko', changeLanguage: vi.fn() }
  })
}))
vi.mock('../../contexts/AuthContext', () => ({
  useAuth: () => ({ updateAppUser: state.updateAppUser })
}))
vi.mock('@tanstack/react-query', () => ({
  useQueryClient: () => ({ invalidateQueries: vi.fn() })
}))
vi.mock('trust-ui-react', async (importOriginal) => ({
  ...(await importOriginal<typeof import('trust-ui-react')>()),
  useToast: () => ({ toast: state.toast })
}))
vi.mock('./UnsavedChangesGuard', () => ({
  default: ({ when }: { when: boolean }) => (when ? <p>guard-armed</p> : null)
}))
vi.mock('./BankBookSection', () => ({ default: () => null }))
vi.mock('../BankSelect', () => ({ default: () => null }))
vi.mock('../CommitteeSelect', () => ({ default: () => null }))
// jsdom has no canvas: the fake pad shows what it was mounted with and mimics
// "다시 서명", which wipes the pad and reports an empty signature.
vi.mock('../SignaturePad', () => ({
  default: forwardRef<
    { clear(): void; hasDrawn(): boolean; lock(): void },
    { initialData?: string; onChange?: (d: string) => void }
  >(function FakePad({ initialData, onChange }, ref) {
    const drawn = useRef(false)
    useEffect(() => {
      state.padMounts += 1
    }, [])
    useImperativeHandle(ref, () => ({
      clear: () => {
        drawn.current = false
        onChange?.('')
      },
      hasDrawn: () => drawn.current,
      lock: () => {}
    }))
    return (
      <>
        <p>pad:{initialData}</p>
        <button
          type="button"
          onClick={() => {
            drawn.current = false
            onChange?.('')
          }}
        >
          sign-again
        </button>
      </>
    )
  })
}))

const appUser = {
  uid: 'u1',
  displayName: 'Ann',
  signature: 'data:image/png;base64,old'
} as AppUser

beforeEach(() => {
  state.updateAppUser = vi.fn().mockResolvedValue(undefined)
  state.toast = vi.fn()
  state.padMounts = 0
})

describe('PersonalSettings signature', () => {
  it('shows the kept signature as saved after 다시 서명 then 저장 without drawing', async () => {
    render(<PersonalSettings appUser={appUser} />)
    fireEvent.click(screen.getByRole('button', { name: 'sign-again' }))
    expect(screen.getByText('settings.unsavedBadge')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'common.save' }))
    await waitFor(() =>
      expect(state.updateAppUser).toHaveBeenCalledWith(
        expect.objectContaining({ signature: 'data:image/png;base64,old' })
      )
    )
    await waitFor(() => expect(screen.queryByText('settings.unsavedBadge')).toBeNull())
    expect(screen.queryByText('guard-armed')).toBeNull()
    // The pad is remounted so it redraws the saved signature, locked.
    expect(screen.getByText('pad:data:image/png;base64,old')).toBeInTheDocument()
    expect(state.padMounts).toBe(2)
  })

  it('moves 저장 into the bottom bar on phones once there are unsaved changes', () => {
    render(<PersonalSettings appUser={appUser} />)
    const bar = () => screen.getByRole('button', { name: 'common.save' }).closest('.fixed')
    expect(bar()).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'sign-again' }))
    expect(bar()).toHaveTextContent('settings.unsavedBadge')
  })
})
