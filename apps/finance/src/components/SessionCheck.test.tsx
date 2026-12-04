import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import SessionCheck from './SessionCheck'

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k: string) => k })
}))

describe('SessionCheck', () => {
  it('says it is checking the sign-in by default', () => {
    render(<SessionCheck />)
    expect(screen.getByRole('status')).toHaveTextContent('auth.checkingSession')
  })

  it('shows a given message instead', () => {
    render(<SessionCheck message="잠시만요" />)
    expect(screen.getByRole('status')).toHaveTextContent('잠시만요')
    expect(screen.queryByText('auth.checkingSession')).toBeNull()
  })
})
