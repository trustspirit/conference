import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import OpsBudgetIncludedList from './OpsBudgetIncludedList'
import type { OpsBudgetInclusion } from '../../types'

const mutateAsync = vi.hoisted(() => vi.fn())

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k: string) => k })
}))
vi.mock('../../hooks/queries/useOpsBudget', () => ({
  useRemoveInclusion: () => ({ mutateAsync, isPending: false })
}))
vi.mock('trust-ui-react', async (importOriginal) => ({
  ...(await importOriginal<typeof import('trust-ui-react')>()),
  useToast: () => ({ toast: vi.fn() })
}))

const inclusion: OpsBudgetInclusion = {
  id: 'inc1',
  categoryId: 'c1',
  requestId: 'r1',
  itemIndex: 0,
  snapshot: {
    amount: 1000,
    amountUsd: 0,
    currency: 'KRW',
    budgetCode: 1,
    description: 'desc',
    payee: 'payee',
    date: '2026-08-01',
    session: 's',
    requestStatus: 'approved'
  },
  addedBy: { uid: 'u', name: 'n', email: 'e' },
  addedAt: new Date()
}

describe('OpsBudgetIncludedList', () => {
  it('confirms 제외 in an in-app dialog instead of window.confirm', async () => {
    const nativeConfirm = vi.spyOn(window, 'confirm')
    mutateAsync.mockResolvedValue(undefined)
    render(
      <MemoryRouter>
        <OpsBudgetIncludedList
          projectId="p1"
          categories={[]}
          inclusions={[inclusion]}
          usdToKrwRate={0}
          readOnly={false}
        />
      </MemoryRouter>
    )

    fireEvent.click(screen.getByRole('button', { name: 'dashboard.opsBudget.exclude' }))
    const dialog = await screen.findByRole('dialog')
    expect(dialog).toHaveTextContent('dashboard.opsBudget.confirmRemoveTitle')
    expect(mutateAsync).not.toHaveBeenCalled()

    fireEvent.click(within(dialog).getByRole('button', { name: 'dashboard.opsBudget.exclude' }))
    await waitFor(() =>
      expect(mutateAsync).toHaveBeenCalledWith({ projectId: 'p1', inclusionId: 'inc1' })
    )
    expect(nativeConfirm).not.toHaveBeenCalled()
  })
})
